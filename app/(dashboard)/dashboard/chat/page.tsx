"use client";

import {
  useEffect, useState, useRef, Suspense, useMemo, memo,
} from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";
import { ArrowLeft, Search } from "lucide-react";
import { HERO_CSS } from "@/components/layout/TwoTonePage";
import { useSwipeAction } from "@/lib/scroll/useSwipeAction";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useNavVisibility } from "@/lib/context/NavVisibilityContext";

// ─── TYPES ───────────────────────────────────────────────────────────────────

type UserProfile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  cely_balance: number;
  wallet_balance: number;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  bio?: string;
  date_of_birth?: string;
  avatar_url?: string;
  community_id?: string;
  community_name?: string;
  community_code?: string;
};

type DM = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  type: string;
  gift_amount: number;
  gift_label?: string;
  gift_cely: number;
  is_read: boolean;
  created_at: string;
};

type Convo = {
  user: UserProfile;
  lastMessage?: DM;
  unreadCount: number;
};

// ─── CONSTANTS ───────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const AVATAR_PALETTE = [
  "#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444",
  "#F97316","#EC4899","#14B8A6","#6366F1","#F59E0B",
];
const TIER_EMOJIS: Record<string, string> = {
  starter: "🌱", standard: "⭐", premium: "💎", elite: "👑",
};

function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function timeAgo(d: string): string {
  const diff  = Date.now() - new Date(d).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 1)   return "now";
  if (mins < 60)  return `${mins}m`;
  if (hours < 24) return `${hours}h`;
  return `${days}d`;
}

// ─── DEMO DATA ───────────────────────────────────────────────────────────────

const DEMO_USERS: UserProfile[] = [
  {
    id: "demo-1", full_name: "Kingsley Eze", username: "kingsley_e",
    role: "champion", tier: "elite", cely_balance: 42800, wallet_balance: 95000,
    account_health: 94, engagement_score: 87, is_verified: true,
    bio: "Crypto investor and community builder. Web3 since 2019. 👑",
    date_of_birth: "1993-11-14",
  },
  {
    id: "demo-2", full_name: "Emeka Nwosu", username: "emeka_n",
    role: "reliable", tier: "premium", cely_balance: 28400, wallet_balance: 62000,
    account_health: 88, engagement_score: 72, is_verified: true,
    bio: "Software engineer at a Lagos fintech. Dad. Lover of fried plantain 🌍",
    date_of_birth: "1990-06-22",
  },
  {
    id: "demo-3", full_name: "Adaeze Okonkwo", username: "adaeze_o",
    role: "contributor", tier: "standard", cely_balance: 15600, wallet_balance: 28000,
    account_health: 81, engagement_score: 55, is_verified: true,
    bio: "HR professional. Abuja. Told my whole office about Celeray 😂",
    date_of_birth: "1996-03-08",
  },
  {
    id: "demo-4", full_name: "Fatima Bello", username: "fatima_b",
    role: "newcomer", tier: "starter", cely_balance: 5200, wallet_balance: 8000,
    account_health: 72, engagement_score: 22, is_verified: false,
    bio: "Student at UniAbuja. Starting small but building up 🌱",
    date_of_birth: "2001-09-30",
  },
  {
    id: "demo-5", full_name: "Tolu Adeyemi", username: "tolu_a",
    role: "newcomer", tier: "standard", cely_balance: 7100, wallet_balance: 19000,
    account_health: 78, engagement_score: 35, is_verified: true,
    bio: "Full-stack dev. Lagos. I audit tokenomics for fun 🚀",
    date_of_birth: "1995-07-04",
  },
];

const DEMO_DMS: Record<string, DM[]> = {
  "demo-1": [
    { id: "dm1", sender_id: "demo-1", receiver_id: "me", content: "Welcome to Celeray! I've been here since closed beta — ask me anything.", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 3600000 * 26).toISOString() },
    { id: "dm4", sender_id: "demo-1", receiver_id: "me", content: "🎁 Sent a High gift", type: "gift", gift_amount: 0, gift_label: "High", gift_cely: 400, is_read: false, created_at: new Date(Date.now() - 3600000 * 2).toISOString() },
  ],
  "demo-2": [
    { id: "dm5", sender_id: "demo-2", receiver_id: "me", content: "Your comment about the reserve fund was spot on. You clearly read the docs 😂", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 86400000).toISOString() },
    { id: "dm6", sender_id: "me", receiver_id: "demo-2", content: "Haha I read everything twice. The tokenomics are surprisingly clean for an early stage project.", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 86400000 + 600000).toISOString() },
  ],
  "demo-3": [
    { id: "dm7", sender_id: "demo-3", receiver_id: "me", content: "Thank you for your message in #introductions! Really made me feel welcome 🙏", type: "text", gift_amount: 0, gift_cely: 0, is_read: false, created_at: new Date(Date.now() - 3600000 * 4).toISOString() },
  ],
};

// ─── AVATAR ──────────────────────────────────────────────────────────────────

function Avatar({ user, size = 40, showOnline = false }: {
  user: UserProfile; size?: number; showOnline?: boolean;
}) {
  const ac = avatarColor(user.full_name || "");
  const [imgErr, setImgErr] = useState(false);
  return (
    <div style={{ position: "relative", flexShrink: 0, width: size, height: size }}>
      <div style={{
        width: size, height: size, borderRadius: "50%",
        background: `linear-gradient(135deg, ${ac}, ${ac}bb)`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "Syne, sans-serif", fontWeight: 800,
        fontSize: size * 0.38, color: "white", border: `2px solid ${ac}55`,
        overflow: "hidden", position: "relative",
      }}>
        {user.full_name?.[0]?.toUpperCase() || "?"}
        {user.avatar_url && !imgErr && (
          <img
            src={user.avatar_url}
            alt={user.full_name}
            onError={() => setImgErr(true)}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
          />
        )}
      </div>
      {showOnline && (
        <div style={{ position: "absolute", bottom: 1, right: 1, width: size * 0.28, height: size * 0.28, borderRadius: "50%", background: "#22C55E", border: "2px solid var(--bg-secondary)", pointerEvents: "none" }} />
      )}
      {user.is_verified && (
        <div style={{ position: "absolute", top: -2, right: -2, width: size * 0.32, height: size * 0.32, borderRadius: "50%", background: "#D4A820", border: "1.5px solid var(--bg-secondary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.14, color: "#050D18", fontWeight: 800, pointerEvents: "none" }}>✓</div>
      )}
    </div>
  );
}

// ─── CONVERSATION ITEM ───────────────────────────────────────────────────────

const ConvoItem = memo(function ConvoItem({
  convo, onClick, onAvatarClick, onArchive, onPin,
}: {
  convo: Convo;
  onClick: () => void;
  onAvatarClick: () => void;
  onArchive?: () => void;
  onPin?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const { user, lastMessage, unreadCount } = convo;
  const swipe = useSwipeAction({ onSwipeLeft: onArchive, onSwipeRight: onPin });

  return (
    <div
      onClick={onClick}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      {...swipe}
      style={{
        ...swipe.style,
        display: "flex", alignItems: "center", gap: 10,
        minHeight: 68, padding: "12px 14px", cursor: "pointer",
        transition: "background 0.15s",
        background: hovered ? "var(--bg-card-hover)" : "transparent",
      }}
    >
      <div onClick={e => { e.stopPropagation(); onAvatarClick(); }}>
        <Avatar user={user} size={42} showOnline />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {user.full_name}
          </span>
          {lastMessage && (
            <span style={{ fontSize: 10, color: "var(--text-disabled)", flexShrink: 0, marginLeft: 6 }}>
              {timeAgo(lastMessage.created_at)}
            </span>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
            {lastMessage
              ? lastMessage.type === "gift" ? "🎁 Sent a gift" : lastMessage.content
              : user.bio?.slice(0, 38) + "…" || `${TIER_EMOJIS[user.tier]} ${user.tier}`}
          </div>
          {unreadCount > 0 && (
            <div style={{ width: 18, height: 18, borderRadius: "50%", background: "#D4A820", fontSize: 10, fontWeight: 800, color: "#050D18", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginLeft: 6 }}>
              {unreadCount}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}, (prev, next) =>
  prev.convo.unreadCount === next.convo.unreadCount &&
  prev.convo.lastMessage?.id === next.convo.lastMessage?.id
);

// ─── MAIN PAGE ───────────────────────────────────────────────────────────────

export default function ChatPage() {
  return (
    <Suspense fallback={
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", flexDirection: "column", gap: 10 }}>
        <Spinner size={24} />
        <div style={{ color: "var(--text-muted)", fontSize: 13, fontFamily: "DM Sans, sans-serif" }}>Loading…</div>
      </div>
    }>
      <ChatContent />
    </Suspense>
  );
}

function ChatContent() {
  const supabase     = createClient();
  const searchParams = useSearchParams();
  const router       = useRouter();
  const { setNavVisible } = useNavVisibility();

  const [convos,      setConvos]      = useState<Convo[]>([]);
  const [convoFilter, setConvoFilter] = useState<"all" | "unread" | "dms" | "community">("all");
  const [archivedIds, setArchivedIds] = useState<Set<string>>(new Set());
  const [pinnedIds,   setPinnedIds]   = useState<Set<string>>(new Set());
  const [search,      setSearch]      = useState("");
  const [allUsers,    setAllUsers]    = useState<UserProfile[]>([]);

  const listScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setNavVisible(false); return () => setNavVisible(true); }, []);

  // Load conversations
  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Redirect ?user= deep-links to the new chat page
      const targetUserId = searchParams?.get("user");
      if (targetUserId) {
        router.replace(`/dashboard/chat/${targetUserId}`);
        return;
      }

      const { data: others } = await supabase
        .from("profiles")
        .select("*, sub_communities!community_id(name, community_code)")
        .neq("id", user.id);
      const realUsers = (others || []).map((p: any) => {
        const comm = p.sub_communities;
        return { ...p, community_name: comm?.name, community_code: comm?.community_code } as UserProfile;
      });
      const realIds  = new Set(realUsers.map((u: UserProfile) => u.id));
      const demoFill = DEMO_USERS.filter(d => !realIds.has(d.id));
      const allU     = [...realUsers, ...demoFill];
      setAllUsers(allU);

      const { data: dms } = await supabase
        .from("direct_messages")
        .select("*")
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order("created_at", { ascending: false });

      const dmList = (dms || []) as DM[];
      const convMap = new Map<string, { last: DM; unread: number }>();
      for (const dm of dmList) {
        const otherId = dm.sender_id === user.id ? dm.receiver_id : dm.sender_id;
        if (!convMap.has(otherId)) {
          convMap.set(otherId, { last: dm, unread: !dm.is_read && dm.receiver_id === user.id ? 1 : 0 });
        } else {
          const cur = convMap.get(otherId)!;
          if (!dm.is_read && dm.receiver_id === user.id) cur.unread++;
        }
      }

      const builtConvos: Convo[] = [];
      for (const [uid, { last, unread }] of convMap.entries()) {
        const u = allU.find((x: UserProfile) => x.id === uid);
        if (u) builtConvos.push({ user: u, lastMessage: last, unreadCount: unread });
      }
      for (const demo of DEMO_USERS) {
        if (!convMap.has(demo.id)) {
          const lastDemo = DEMO_DMS[demo.id]?.[DEMO_DMS[demo.id].length - 1];
          const unread   = DEMO_DMS[demo.id]?.filter(d => d.receiver_id === "me" && !d.is_read).length || 0;
          builtConvos.push({ user: demo, lastMessage: lastDemo, unreadCount: unread });
        }
      }
      setConvos(builtConvos);
    }
    load();
  }, []);

  const filteredConvos = useMemo(() => {
    let list = convos.filter(c => !archivedIds.has(c.user.id));
    list = [...list.filter(c => pinnedIds.has(c.user.id)), ...list.filter(c => !pinnedIds.has(c.user.id))];
    if (convoFilter === "unread")    return list.filter(c => c.unreadCount > 0);
    if (convoFilter === "dms")       return list.filter(c => !c.user.community_id);
    if (convoFilter === "community") return list.filter(c => !!c.user.community_id);
    return list;
  }, [convos, convoFilter, archivedIds, pinnedIds]);

  const convoVirtualizer = useVirtualizer({
    count: filteredConvos.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => 68,
    overscan: 5,
  });

  const searchResults = search
    ? allUsers.filter(u =>
        u.full_name.toLowerCase().includes(search.toLowerCase()) ||
        (u.username || "").toLowerCase().includes(search.toLowerCase())
      )
    : [];

  return (
    <>
      <style>{HERO_CSS + `
        .mobile-bottom-nav { display: none !important; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 2px; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); }
        .chat-list-search::placeholder { color: var(--hero-muted); }
      `}</style>

      <div style={{
        height: "calc(var(--visual-viewport-height, 100dvh) - 60px)",
        display: "flex", flexDirection: "column",
        overflow: "hidden", overscrollBehavior: "none",
        background: "var(--hero-bg)",
        transform: "translateY(var(--viewport-offset-top, 0px))",
      }}>
        {/* Dark hero — back button + search + filter pills */}
        <div style={{ padding: "14px 16px 18px", flexShrink: 0 }}>

          {/* Back button */}
          <button
            onClick={() => router.back()}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              marginBottom: 14, background: "none", border: "none",
              cursor: "pointer", color: "var(--hero-muted)",
              fontSize: 13, fontWeight: 600, fontFamily: "DM Sans, sans-serif",
              padding: 0,
            }}
          >
            <ArrowLeft size={15} strokeWidth={2} />
          </button>

          {/* Search input */}
          <div style={{ position: "relative" }}>
            <Search
              size={16}
              strokeWidth={2}
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--hero-muted)" }}
            />
            <input
              className="chat-list-search"
              style={{
                width: "100%", padding: "10px 16px 10px 36px",
                background: "var(--hero-pill-bg)", borderRadius: 99,
                border: "1px solid var(--hero-border)", outline: "none",
                color: "var(--hero-text)", fontSize: 13,
                fontFamily: "DM Sans, sans-serif", boxSizing: "border-box" as const,
                minHeight: 44,
              }}
              placeholder="Search users…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Card surface — filter pills + conversation list */}
        <div style={{
          flex: 1, display: "flex", flexDirection: "column",
          background: "var(--bg-secondary)", borderRadius: "24px 24px 0 0",
          marginTop: -16, position: "relative", zIndex: 2, overflow: "hidden",
        }}>

          {/* Filter pills — top of curved container */}
          <div style={{
            padding: "14px 16px 10px", flexShrink: 0,
            display: "flex", gap: 6, overflowX: "auto",
            opacity: search ? 0 : 1,
            pointerEvents: search ? "none" : "auto",
          }}>
            {(["all", "unread", "dms", "community"] as const).map(f => (
              <button
                key={f}
                onClick={() => setConvoFilter(f)}
                style={{
                  padding: "0 12px", height: 32,
                  borderRadius: 99, border: "none", cursor: "pointer",
                  fontSize: 11, fontWeight: 700, whiteSpace: "nowrap",
                  flexShrink: 0,
                  background: convoFilter === f
                    ? "linear-gradient(135deg,#D4A820,#F0C93A)"
                    : "var(--bg-card-hover)",
                  color: convoFilter === f ? "#050D18" : "var(--text-secondary)",
                }}
              >
                {f === "all" ? "All" : f === "unread" ? "Unread" : f === "dms" ? "DMs" : "Community"}
              </button>
            ))}
          </div>

          {/* Scrollable conversation list */}
          <div
            ref={listScrollRef}
            className="scroll-container"
            style={{
              flex: 1, overflowY: "auto", overscrollBehavior: "contain",
              paddingTop: 4, paddingBottom: 80,
            }}
          >
            {search ? (
              <div>
                <div style={{ padding: "4px 14px 8px", fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Search results
                </div>
                {searchResults.length === 0 ? (
                  <div style={{ padding: "20px 14px", fontSize: 13, color: "var(--text-muted)", textAlign: "center" }}>No users found</div>
                ) : searchResults.map(u => (
                  <ConvoItem
                    key={u.id}
                    convo={{ user: u, unreadCount: 0 }}
                    onClick={() => router.push(`/dashboard/chat/${u.id}`)}
                    onAvatarClick={() => router.push(`/dashboard/users/${u.id}`)}
                  />
                ))}
              </div>
            ) : (
              <div style={{ height: convoVirtualizer.getTotalSize(), position: "relative", minHeight: "100%" }}>
                {convoVirtualizer.getVirtualItems().map(vItem => {
                  const c = filteredConvos[vItem.index];
                  if (!c) return null;
                  return (
                    <div
                      key={c.user.id}
                      style={{
                        position: "absolute", top: 0, left: 0, width: "100%",
                        height: vItem.size,
                        transform: `translateY(${vItem.start}px)`,
                        willChange: "transform",
                      }}
                    >
                      <ConvoItem
                        convo={c}
                        onClick={() => router.push(`/dashboard/chat/${c.user.id}`)}
                        onAvatarClick={() => router.push(`/dashboard/users/${c.user.id}`)}
                        onArchive={() => setArchivedIds(prev => new Set([...prev, c.user.id]))}
                        onPin={() => setPinnedIds(prev => {
                          const s = new Set(prev);
                          s.has(c.user.id) ? s.delete(c.user.id) : s.add(c.user.id);
                          return s;
                        })}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
