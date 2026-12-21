"use client";

import {
  useEffect, useState, useRef, Suspense, useMemo, memo,
} from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";
import {
  Search, MailOpen, Archive, BellOff, Lock, Pin, Star,
  Eraser, Trash2, X, AlertTriangle,
} from "lucide-react";
import { HERO_CSS } from "@/components/layout/TwoTonePage";
import { useSwipeAction } from "@/lib/scroll/useSwipeAction";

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

function toggleSet<T>(s: Set<T>, v: T): Set<T> {
  const n = new Set(s);
  n.has(v) ? n.delete(v) : n.add(v);
  return n;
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
        fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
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
  convo, onClick, onAvatarClick, onArchive, onPin, onLongPress,
  isMuted, isLocked, isFavourite, isPinned,
}: {
  convo: Convo;
  onClick: () => void;
  onAvatarClick: () => void;
  onArchive?: () => void;
  onPin?: () => void;
  onLongPress?: () => void;
  isMuted?: boolean;
  isLocked?: boolean;
  isFavourite?: boolean;
  isPinned?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const { user, lastMessage, unreadCount } = convo;
  const swipe = useSwipeAction({ onSwipeLeft: onArchive, onSwipeRight: onPin });

  const pressTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOrigin  = useRef<{ x: number; y: number } | null>(null);
  const didLongPress = useRef(false);

  function startPress(clientX: number, clientY: number) {
    pressOrigin.current = { x: clientX, y: clientY };
    pressTimer.current  = setTimeout(() => {
      didLongPress.current = true;
      navigator.vibrate?.(30);
      onLongPress?.();
    }, 500);
  }

  function cancelPress() {
    if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null; }
    pressOrigin.current = null;
  }

  function checkMove(clientX: number, clientY: number) {
    if (!pressOrigin.current) return;
    const dx = clientX - pressOrigin.current.x;
    const dy = clientY - pressOrigin.current.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) cancelPress();
  }

  return (
    <div
      onClick={() => {
        if (didLongPress.current) { didLongPress.current = false; return; }
        onClick();
      }}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onContextMenu={e => { e.preventDefault(); onLongPress?.(); }}
      onMouseDown={e => { if (e.button === 0) startPress(e.clientX, e.clientY); }}
      onMouseUp={cancelPress}
      onMouseLeave={cancelPress}
      onTouchStart={e => { swipe.onTouchStart(e); startPress(e.touches[0].clientX, e.touches[0].clientY); }}
      onTouchMove={e => { checkMove(e.touches[0].clientX, e.touches[0].clientY); }}
      onTouchEnd={e => { swipe.onTouchEnd(e); cancelPress(); }}
      onTouchCancel={() => { swipe.onTouchCancel(); cancelPress(); }}
      style={{
        ...swipe.style,
        display: "flex", alignItems: "center", gap: 10,
        padding: "10px 16px", cursor: "pointer",
        transition: "background 0.15s",
        background: hovered ? "var(--bg-card-hover)" : "transparent",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
    >
      <div onClick={e => { e.stopPropagation(); onAvatarClick(); }}>
        <Avatar user={user} size={42} showOnline />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0, flex: 1, overflow: "hidden" }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {user.full_name}
            </span>
            {isPinned    && <span style={{ fontSize: 9, flexShrink: 0 }}>📌</span>}
            {isFavourite && <span style={{ fontSize: 9, flexShrink: 0 }}>⭐</span>}
            {isMuted     && <span style={{ fontSize: 9, flexShrink: 0 }}>🔕</span>}
            {isLocked    && <span style={{ fontSize: 9, flexShrink: 0 }}>🔒</span>}
          </div>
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
          {!isMuted && unreadCount > 0 && (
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
  prev.convo.lastMessage?.id === next.convo.lastMessage?.id &&
  prev.isMuted     === next.isMuted &&
  prev.isLocked    === next.isLocked &&
  prev.isFavourite === next.isFavourite &&
  prev.isPinned    === next.isPinned
);

// ─── CHAT CONTEXT MENU ───────────────────────────────────────────────────────

function ChatContextMenu({
  convo, currentUserId,
  isMuted, isLocked, isPinned, isFavourite,
  onAction, onClose,
}: {
  convo: Convo;
  currentUserId: string;
  isMuted: boolean;
  isLocked: boolean;
  isPinned: boolean;
  isFavourite: boolean;
  onAction: (action: string) => void;
  onClose: () => void;
}) {
  const [previewMsgs, setPreviewMsgs] = useState<DM[]>([]);
  const [confirming,  setConfirming]  = useState<"clear" | "delete" | null>(null);
  const [visible,     setVisible]     = useState(false);
  const supabase = createClient();
  const uid    = convo.user.id;
  const isDemo = uid.startsWith("demo-");

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 10);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    async function loadPreview() {
      if (isDemo) {
        setPreviewMsgs((DEMO_DMS[uid] || []).slice(-3));
        return;
      }
      const { data } = await supabase
        .from("direct_messages")
        .select("*")
        .or(`and(sender_id.eq.${currentUserId},receiver_id.eq.${uid}),and(sender_id.eq.${uid},receiver_id.eq.${currentUserId})`)
        .order("created_at", { ascending: false })
        .limit(3);
      setPreviewMsgs(((data || []) as DM[]).reverse());
    }
    loadPreview();
  }, [uid, currentUserId]);

  const ACTIONS = [
    { key: "unread",    Icon: MailOpen,  color: "#1A8FBF", label: "Mark as Unread",                                       warn: false },
    { key: "archive",   Icon: Archive,   color: "#F97316", label: "Archive",                                               warn: false },
    { key: "mute",      Icon: BellOff,   color: "#6B7280", label: isMuted    ? "Unmute"            : "Mute",               warn: false },
    { key: "lock",      Icon: Lock,      color: "#8B5CF6", label: isLocked   ? "Unlock Chat"       : "Lock Chat",          warn: false },
    { key: "pin",       Icon: Pin,       color: "#D4A820", label: isPinned   ? "Unpin"             : "Pin Chat",           warn: false },
    { key: "favourite", Icon: Star,      color: "#F59E0B", label: isFavourite ? "Remove from Favourites" : "Add to Favourites", warn: false },
    { key: "clear",     Icon: Eraser,    color: "#F97316", label: "Clear Chat",                                            warn: true  },
    { key: "delete",    Icon: Trash2,    color: "#EF4444", label: "Delete Chat",                                           warn: true  },
  ];

  const STATE_BADGE: Record<string, { active: boolean; color: string; bg: string }> = {
    mute:      { active: isMuted,     color: "#6B7280", bg: "rgba(107,114,128,0.15)" },
    lock:      { active: isLocked,    color: "#8B5CF6", bg: "rgba(139,92,246,0.15)"  },
    pin:       { active: isPinned,    color: "#D4A820", bg: "rgba(212,168,32,0.15)"  },
    favourite: { active: isFavourite, color: "#F59E0B", bg: "rgba(245,158,11,0.15)" },
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 300,
        background: visible ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0)",
        transition: "background 0.25s",
        display: "flex", alignItems: "flex-end",
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: "100%",
          background: "var(--bg-secondary)",
          borderRadius: "22px 22px 0 0",
          transform: visible ? "translateY(0)" : "translateY(100%)",
          transition: "transform 0.3s cubic-bezier(0.34,1.56,0.64,1)",
          maxHeight: "88dvh",
          overflowY: "auto",
          position: "relative",
          paddingBottom: "env(safe-area-inset-bottom, 20px)",
        }}
      >
        {/* Drag handle */}
        <div style={{ display: "flex", justifyContent: "center", padding: "12px 0 4px" }}>
          <div style={{ width: 36, height: 4, borderRadius: 2, background: "var(--border-default)" }} />
        </div>

        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: "absolute", top: 14, right: 16,
            width: 28, height: 28, borderRadius: "50%",
            background: "var(--bg-card)", border: "1px solid var(--border-subtle)",
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <X size={14} color="var(--text-secondary)" />
        </button>

        {/* User header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px 16px" }}>
          <Avatar user={convo.user} size={48} />
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
              {convo.user.full_name}
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, textTransform: "capitalize", fontFamily: "system-ui, -apple-system, sans-serif", color: ROLE_COLORS[convo.user.role] || "#888" }}>
              {convo.user.role}
            </div>
          </div>
        </div>

        {/* Message preview */}
        {previewMsgs.length > 0 && (
          <div style={{
            margin: "0 16px 14px",
            background: "var(--bg-card)",
            border: "1px solid var(--border-subtle)",
            borderRadius: 16,
            padding: "12px 14px",
            display: "flex", flexDirection: "column", gap: 8,
          }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>
              Preview
            </div>
            {previewMsgs.map(msg => {
              const isMe = msg.sender_id === currentUserId || msg.sender_id === "me";
              return (
                <div key={msg.id} style={{ display: "flex", justifyContent: isMe ? "flex-end" : "flex-start" }}>
                  <div style={{
                    maxWidth: "78%",
                    background: isMe ? "rgba(212,168,32,0.14)" : "rgba(255,255,255,0.06)",
                    border: `1px solid ${isMe ? "rgba(212,168,32,0.2)" : "rgba(255,255,255,0.08)"}`,
                    borderRadius: isMe ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                    padding: "7px 11px",
                    fontSize: 12,
                    color: "var(--text-primary)",
                    lineHeight: 1.45,
                    fontFamily: "system-ui, -apple-system, sans-serif",
                  }}>
                    {msg.type === "gift" ? "🎁 Sent a gift" : msg.content}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Divider */}
        <div style={{ height: 1, background: "var(--border-subtle)", margin: "0 0 4px" }} />

        {/* Action list — or inline confirmation */}
        {confirming ? (
          <div style={{ padding: "20px 20px 24px" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 20 }}>
              <div style={{ width: 40, height: 40, borderRadius: "50%", background: "rgba(239,68,68,0.12)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <AlertTriangle size={18} color="#EF4444" strokeWidth={2} />
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4, fontFamily: "system-ui, -apple-system, sans-serif" }}>
                  {confirming === "clear" ? "Clear this chat?" : "Delete this chat?"}
                </div>
                <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5, fontFamily: "system-ui, -apple-system, sans-serif" }}>
                  {confirming === "clear"
                    ? "All messages will be permanently deleted. The conversation will remain in your list."
                    : "All messages will be deleted and this conversation will be removed from your list. This cannot be undone."}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={() => setConfirming(null)}
                style={{ flex: 1, padding: "13px", borderRadius: 12, background: "var(--bg-card)", border: "1px solid var(--border-subtle)", color: "var(--text-primary)", fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 14, fontWeight: 600, cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                onClick={() => onAction(confirming)}
                style={{ flex: 1, padding: "13px", borderRadius: 12, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)", color: "#EF4444", fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 14, fontWeight: 700, cursor: "pointer" }}
              >
                {confirming === "clear" ? "Clear" : "Delete"}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ paddingBottom: 12 }}>
            {ACTIONS.map((a) => {
              const badge = STATE_BADGE[a.key];
              return (
                <button
                  key={a.key}
                  onClick={() => a.warn ? setConfirming(a.key as "clear" | "delete") : onAction(a.key)}
                  style={{
                    display: "flex", alignItems: "center", gap: 14,
                    width: "100%", padding: "13px 20px",
                    background: "transparent", border: "none",
                    cursor: "pointer", textAlign: "left",
                    transition: "background 0.15s",
                  }}
                  onMouseOver={e => { e.currentTarget.style.background = "rgba(255,255,255,0.03)"; }}
                  onMouseOut={e => { e.currentTarget.style.background = "transparent"; }}
                >
                  <div style={{
                    width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
                    background: `${a.color}18`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <a.Icon size={18} color={a.color} strokeWidth={1.8} />
                  </div>
                  <span style={{
                    flex: 1,
                    fontSize: 14, fontWeight: 600,
                    color: a.key === "delete" ? "#EF4444" : "var(--text-primary)",
                    fontFamily: "system-ui, -apple-system, sans-serif",
                  }}>
                    {a.label}
                  </span>
                  {badge?.active && (
                    <span style={{
                      fontSize: 10, fontWeight: 700, borderRadius: 99,
                      padding: "2px 8px",
                      background: badge.bg, color: badge.color,
                    }}>
                      ON
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MAIN PAGE ───────────────────────────────────────────────────────────────

export default function ChatPage() {
  return (
    <Suspense fallback={
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", flexDirection: "column", gap: 10 }}>
        <Spinner size={24} />
        <div style={{ color: "var(--text-muted)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading…</div>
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
  const [convos,        setConvos]        = useState<Convo[]>([]);
  const [convoFilter,   setConvoFilter]   = useState<"all" | "unread" | "dms" | "community">("all");
  const [archivedIds,   setArchivedIds]   = useState<Set<string>>(new Set());
  const [pinnedIds,     setPinnedIds]     = useState<Set<string>>(new Set());
  const [mutedIds,      setMutedIds]      = useState<Set<string>>(new Set());
  const [lockedIds,     setLockedIds]     = useState<Set<string>>(new Set());
  const [favouriteIds,  setFavouriteIds]  = useState<Set<string>>(new Set());
  const [search,        setSearch]        = useState("");
  const [allUsers,      setAllUsers]      = useState<UserProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [contextMenu,   setContextMenu]   = useState<Convo | null>(null);
  const [lockGuard,     setLockGuard]     = useState<string | null>(null);


  // Realtime: update conversation list when a new DM arrives
  useEffect(() => {
    if (!currentUserId) return;
    const ch = supabase
      .channel(`dm-list-${currentUserId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "direct_messages",
      }, (payload) => {
        const dm = payload.new as DM;
        const isForMe = dm.sender_id === currentUserId || dm.receiver_id === currentUserId;
        if (!isForMe) return;
        const otherId = dm.sender_id === currentUserId ? dm.receiver_id : dm.sender_id;
        // If the user is currently inside that chat, the chat page marks the
        // message as read immediately — don't show an unread indicator here
        const chatIsOpen = typeof window !== "undefined" &&
          window.location.pathname === `/dashboard/chat/${otherId}`;
        setConvos(prev => {
          const existing = prev.find(c => c.user.id === otherId);
          if (existing) {
            return prev.map(c =>
              c.user.id === otherId
                ? { ...c, lastMessage: dm, unreadCount: dm.receiver_id === currentUserId && !chatIsOpen ? c.unreadCount + 1 : c.unreadCount }
                : c
            );
          }
          // New conversation partner — look them up from allUsers
          const u = allUsers.find(x => x.id === otherId);
          if (!u) return prev;
          return [{ user: u, lastMessage: dm, unreadCount: dm.receiver_id === currentUserId && !chatIsOpen ? 1 : 0 }, ...prev];
        });
      })
      .subscribe();
    return () => { ch.unsubscribe(); };
  }, [currentUserId, allUsers]);

  // Load conversations
  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      const targetUserId = searchParams?.get("user");
      if (targetUserId) {
        router.replace(`/dashboard/chat/${targetUserId}`);
        return;
      }

      const [othersRes, dmsRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("*, sub_communities!community_id(name, community_code)")
          .neq("id", user.id),
        supabase
          .from("direct_messages")
          .select("*")
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .order("created_at", { ascending: false }),
      ]);

      const realUsers = (othersRes.data || []).map((p: any) => {
        const comm = p.sub_communities;
        return { ...p, community_name: comm?.name, community_code: comm?.community_code } as UserProfile;
      });
      const realIds  = new Set(realUsers.map((u: UserProfile) => u.id));
      const demoFill = DEMO_USERS.filter(d => !realIds.has(d.id));
      const allU     = [...realUsers, ...demoFill];
      setAllUsers(allU);

      const dms = dmsRes.data;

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

  // ── Action handler ──────────────────────────────────────────────────────────

  async function handleAction(action: string, convo: Convo) {
    const uid    = convo.user.id;
    const isDemo = uid.startsWith("demo-");

    switch (action) {
      case "unread":
        if (!isDemo && currentUserId) {
          await supabase
            .from("direct_messages")
            .update({ is_read: false })
            .eq("sender_id", uid)
            .eq("receiver_id", currentUserId)
            .eq("is_read", true);
        }
        setConvos(prev => prev.map(c =>
          c.user.id === uid ? { ...c, unreadCount: Math.max(c.unreadCount, 1) } : c
        ));
        break;

      case "archive":
        setArchivedIds(prev => new Set([...prev, uid]));
        break;

      case "mute":
        setMutedIds(prev => toggleSet(prev, uid));
        break;

      case "lock":
        setLockedIds(prev => toggleSet(prev, uid));
        break;

      case "pin":
        setPinnedIds(prev => toggleSet(prev, uid));
        break;

      case "favourite":
        setFavouriteIds(prev => toggleSet(prev, uid));
        break;

      case "clear":
        if (!isDemo && currentUserId) {
          await supabase
            .from("direct_messages")
            .delete()
            .or(`and(sender_id.eq.${currentUserId},receiver_id.eq.${uid}),and(sender_id.eq.${uid},receiver_id.eq.${currentUserId})`);
        }
        if (isDemo) DEMO_DMS[uid] = [];
        setConvos(prev => prev.map(c =>
          c.user.id === uid ? { ...c, lastMessage: undefined, unreadCount: 0 } : c
        ));
        break;

      case "delete":
        if (!isDemo && currentUserId) {
          await supabase
            .from("direct_messages")
            .delete()
            .or(`and(sender_id.eq.${currentUserId},receiver_id.eq.${uid}),and(sender_id.eq.${uid},receiver_id.eq.${currentUserId})`);
        }
        if (isDemo) DEMO_DMS[uid] = [];
        setConvos(prev => prev.filter(c => c.user.id !== uid));
        break;
    }

    setContextMenu(null);
  }

  const filteredConvos = useMemo(() => {
    let list = convos.filter(c => !archivedIds.has(c.user.id));
    list = [...list.filter(c => pinnedIds.has(c.user.id)), ...list.filter(c => !pinnedIds.has(c.user.id))];
    if (convoFilter === "unread")    return list.filter(c => c.unreadCount > 0);
    if (convoFilter === "dms")       return list.filter(c => !c.user.community_id);
    if (convoFilter === "community") return list.filter(c => !!c.user.community_id);
    return list;
  }, [convos, convoFilter, archivedIds, pinnedIds]);

  const searchResults = search
    ? allUsers.filter(u =>
        u.full_name.toLowerCase().includes(search.toLowerCase()) ||
        (u.username || "").toLowerCase().includes(search.toLowerCase())
      )
    : [];

  return (
    <>
      <style>{HERO_CSS + `
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 2px; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); }
        .chat-list-search::placeholder { color: var(--hero-muted); }
      `}</style>

      <div style={{
        height: "calc(var(--visual-viewport-height, 100dvh) - 60px)",
        overflowY: "auto",
        overscrollBehavior: "contain",
        background: "var(--hero-bg)",
        transform: "translateY(var(--viewport-offset-top, 0px))",
      }}>

        {/* Page label */}
        <div style={{ padding: "10px 16px 2px", fontSize: 12, fontWeight: 700, color: "var(--hero-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
          Chats
        </div>

        {/* Search bar */}
        <div style={{ padding: "8px 16px 36px" }}>
          <div style={{ position: "relative" }}>
            <Search
              size={15} strokeWidth={2}
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--hero-muted)" }}
            />
            <input
              className="chat-list-search"
              style={{
                width: "100%", padding: "9px 16px 9px 34px",
                background: "var(--hero-pill-bg)", borderRadius: 99,
                border: "none", outline: "none",
                color: "var(--hero-text)", fontSize: 13,
                fontFamily: "system-ui, -apple-system, sans-serif", boxSizing: "border-box" as const,
              }}
              placeholder="Search users…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Card surface */}
        <div style={{
          background: "var(--bg-secondary)",
          borderRadius: "22px 22px 0 0",
          marginTop: -16,
          minHeight: "calc(var(--visual-viewport-height, 100dvh) + 60px)",
        }}>

          {/* Filter pills */}
          <div style={{
            padding: "12px 16px 8px",
            display: "flex", gap: 6, overflowX: "auto",
            opacity: search ? 0 : 1,
            pointerEvents: search ? "none" : "auto",
            transition: "opacity 0.15s",
          }}>
            {(["all", "unread", "dms", "community"] as const).map(f => (
              <button
                key={f}
                onClick={() => setConvoFilter(f)}
                style={{
                  padding: "0 12px", height: 28,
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

          {/* Conversation list */}
          <div style={{ paddingTop: 2, paddingBottom: 100 }}>
            {search ? (
              <>
                <div style={{ padding: "4px 16px 6px", fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Search results
                </div>
                {searchResults.length === 0 ? (
                  <div style={{ padding: "20px 16px", fontSize: 13, color: "var(--text-muted)", textAlign: "center" }}>No users found</div>
                ) : searchResults.map(u => (
                  <ConvoItem
                    key={u.id}
                    convo={{ user: u, unreadCount: 0 }}
                    onClick={() => router.push(`/dashboard/chat/${u.id}`)}
                    onAvatarClick={() => router.push(`/dashboard/users/${u.id}`)}
                  />
                ))}
              </>
            ) : (
              filteredConvos.map(c => (
                <ConvoItem
                  key={c.user.id}
                  convo={c}
                  onClick={() => {
                    if (lockedIds.has(c.user.id)) { setLockGuard(c.user.id); return; }
                    router.push(`/dashboard/chat/${c.user.id}`);
                  }}
                  onAvatarClick={() => router.push(`/dashboard/users/${c.user.id}`)}
                  onArchive={() => setArchivedIds(prev => new Set([...prev, c.user.id]))}
                  onPin={() => setPinnedIds(prev => toggleSet(prev, c.user.id))}
                  onLongPress={() => setContextMenu(c)}
                  isMuted={mutedIds.has(c.user.id)}
                  isLocked={lockedIds.has(c.user.id)}
                  isFavourite={favouriteIds.has(c.user.id)}
                  isPinned={pinnedIds.has(c.user.id)}
                />
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Context menu overlay ── */}
      {contextMenu && (
        <ChatContextMenu
          convo={contextMenu}
          currentUserId={currentUserId}
          isMuted={mutedIds.has(contextMenu.user.id)}
          isLocked={lockedIds.has(contextMenu.user.id)}
          isPinned={pinnedIds.has(contextMenu.user.id)}
          isFavourite={favouriteIds.has(contextMenu.user.id)}
          onAction={action => handleAction(action, contextMenu)}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* ── Lock guard modal ── */}
      {lockGuard && (
        <div
          onClick={() => setLockGuard(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 200, display: "flex", alignItems: "flex-end" }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ width: "100%", background: "var(--bg-secondary)", borderRadius: "22px 22px 0 0", padding: "36px 24px 48px", textAlign: "center" }}
          >
            <div style={{ fontSize: 44, marginBottom: 14 }}>🔒</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8, fontFamily: "system-ui, -apple-system, sans-serif" }}>
              Chat is Locked
            </div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 28, fontFamily: "system-ui, -apple-system, sans-serif" }}>
              Long-press on this conversation to unlock it.
            </div>
            <button
              onClick={() => setLockGuard(null)}
              style={{ width: "100%", padding: "14px", borderRadius: 12, background: "rgba(212,168,32,0.12)", border: "1px solid rgba(212,168,32,0.25)", color: "#D4A820", fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 14, fontWeight: 700, cursor: "pointer" }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
