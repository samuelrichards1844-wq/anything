"use client";
import { useState, useRef, useEffect } from "react";

// ─── Emoji data ────────────────────────────────────────────────────
const CATEGORIES = [
  {
    id: "recent",
    icon: "🕐",
    label: "Recent",
    emojis: [] as string[], // filled from localStorage
  },
  {
    id: "smileys",
    icon: "😊",
    label: "Smileys",
    emojis: [
      "😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇","🥰","😍","🤩",
      "😘","😗","😚","😙","🥲","😋","😛","😜","🤪","😝","🤑","🤗","🤭","🤫","🤔","🤐",
      "🤨","😐","😑","😶","😏","😒","🙄","😬","🤥","😌","😔","😪","🤤","😴","😷","🤒",
      "🤕","🤢","🤮","🤧","🥵","🥶","🥴","😵","🤯","🤠","🥳","🥸","😎","🤓","🧐","😕",
      "😟","🙁","☹️","😮","😯","😲","😳","🥺","😦","😧","😨","😰","😥","😢","😭","😱",
      "😖","😣","😞","😓","😩","😫","🥱","😤","😡","😠","🤬","😈","👿","💀","☠️","💩",
      "🤡","👹","👺","👻","👽","👾","🤖",
    ],
  },
  {
    id: "hearts",
    icon: "❤️",
    label: "Hearts",
    emojis: [
      "❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❤️‍🔥","❤️‍🩹","❣️","💕","💞","💓",
      "💗","💖","💘","💝","💟","🫀","💋","💌","💫","⭐","🌟","✨","💥","🔥","🌈","🎉",
      "🎊","🎈","🎁","🎀","🏆","🥇","👑","💎","🌹","🌸","🌺","🌼","🌻","🌷","🍀","🌿",
      "🌙","⭐","☀️","🌊","🌸","💐","🦋","🌈","✨",
    ],
  },
  {
    id: "hands",
    icon: "👋",
    label: "Hands",
    emojis: [
      "👋","🤚","🖐️","✋","🖖","👌","🤌","🤏","✌️","🤞","🤟","🤘","🤙","👈","👉","👆",
      "☝️","👍","👎","✊","👊","🤛","🤜","👏","🙌","👐","🤲","🤝","🙏","✍️","💅","🤳",
      "💪","🦾","🫂","🫶","👐","🤜","🤛","✊","👊","💪","🙌","👏","🤝","🙏",
      "🫰","🫵","🫱","🫲","🫳","🫴",
    ],
  },
  {
    id: "people",
    icon: "👨",
    label: "People",
    emojis: [
      "👶","🧒","👦","👧","🧑","👱","👨","🧔","👩","🧓","👴","👵","🙍","🙎","🙅","🙆",
      "💁","🙋","🧏","🙇","🤦","🤷","👮","🕵️","💂","🥷","👷","🫅","🤴","👸","👰","🤵",
      "🫃","🫄","🤰","🤱","👼","🎅","🤶","🧙","🧚","🧛","🧜","🧝","🧞","🧟","🧌",
      "🏃","🚶","🧍","🧎","🪂","🏇","🧗","🚵","🚴","🧘","🛀","🛌",
    ],
  },
  {
    id: "nature",
    icon: "🐶",
    label: "Nature",
    emojis: [
      "🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🐔",
      "🐧","🐦","🦆","🦅","🦉","🦇","🐺","🦄","🐝","🦋","🐌","🐞","🐜","🐢","🐍","🦎",
      "🐙","🦑","🦞","🦀","🐡","🐠","🐟","🐬","🐳","🦈","🐊","🐅","🐆","🦓","🦍","🐘",
      "🦒","🦘","🐃","🐎","🐖","🐏","🐑","🦙","🐐","🦌","🐕","🐩","🐈","🌵","🎄","🌲",
      "🌳","🌴","🌱","🌿","☘️","🍀","🍃","🍂","🍁","🍄","🌾","💐","🌷","🌹","🌺","🌸",
      "🌼","🌻","☀️","🌕","🌙","⭐","🌟","⚡","☄️","💥","🔥","🌊","🌈","☁️","❄️","🌀",
    ],
  },
  {
    id: "food",
    icon: "🍔",
    label: "Food",
    emojis: [
      "🍎","🍊","🍋","🍇","🍓","🫐","🍒","🍑","🥭","🍍","🥥","🥝","🍅","🍆","🥑","🌽",
      "🥕","🧄","🥦","🥬","🥐","🍞","🥖","🧀","🥚","🍳","🥞","🧇","🥓","🥩","🍗","🍖",
      "🌭","🍔","🍟","🍕","🌮","🌯","🥗","🍝","🍜","🍲","🍛","🍣","🍱","🥟","🍤","🍙",
      "🍚","🍘","🍥","🧁","🍭","🍬","🍫","🍿","🍩","🍪","🍯","🧃","🥤","🧋","☕","🍵",
      "🍺","🍻","🥂","🍷","🥃","🍸","🍹","🍾",
    ],
  },
  {
    id: "activity",
    icon: "⚽",
    label: "Activity",
    emojis: [
      "⚽","🏀","🏈","⚾","🎾","🏐","🏉","🎱","🏓","🏸","🥊","🥋","🎯","🎳","🎮","🕹️",
      "🎲","🧩","🎭","🎨","🎪","🤹","🎢","🎡","🎠","🎬","🎤","🎧","🎼","🎵","🎶","🎷",
      "🎸","🎹","🎺","🎻","🥁","🪘","🏋️","🤸","🤺","⛹️","🏌️","🤽","🧘","🏆","🥇","🥈",
      "🥉","🏅","🎖️","🏵️","🎗️","🎫","🎟️",
    ],
  },
  {
    id: "travel",
    icon: "✈️",
    label: "Travel",
    emojis: [
      "🚗","🚕","🚙","🚌","🏎️","🚓","🚑","🚒","🚐","🛻","🚚","🛵","🚲","🛹","✈️","🚁",
      "🛸","🚀","🛳️","🚢","🛥️","🚤","⛵","🏕️","🏖️","🏜️","🏝️","🏞️","🏟️","🏛️","🏗️",
      "🏘️","🏠","🏡","🏢","🏬","🏥","🏦","🏨","🏩","🏪","🏫","🏭","🏯","🏰","💒","🗼",
      "🗽","⛪","🕌","🕍","⛩️","🕋","⛲","⛺","🌁","🌃","🏙️","🌄","🌅","🌆","🌇","🌉",
      "🗺️","🧭","🌐","🗾","🌋","🏔️","⛰️","🌊",
    ],
  },
  {
    id: "symbols",
    icon: "💯",
    label: "Symbols",
    emojis: [
      "💯","✅","❌","❓","❗","‼️","⁉️","⚠️","🔴","🟠","🟡","🟢","🔵","🟣","⚫","⚪",
      "🔺","🔻","🔷","🔶","🔹","🔸","▪️","▫️","🔔","🔕","🔇","🔊","📢","📣","🔑","🗝️",
      "🔐","🔒","🔓","💡","🔦","🕯️","💰","💴","💵","💶","💷","💸","💳","🪙","💎","⚖️",
      "🔧","🔩","⚙️","🔗","📱","💻","⌨️","🖥️","📷","📸","📹","🎥","📞","☎️","📺","📻",
      "⌚","⏰","📌","📍","📎","✂️","📝","✏️","🔍","🔎","🏧","🚾","♿","🅿️","🚫","⛔",
    ],
  },
];

const RECENT_KEY = "celeray-recent-emoji";
const MAX_RECENT = 30;

function getRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch { return []; }
}
function addRecent(emoji: string) {
  const prev = getRecent().filter(e => e !== emoji);
  const next = [emoji, ...prev].slice(0, MAX_RECENT);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
}

// ─── Component ────────────────────────────────────────────────────
interface Props {
  onSelect: (emoji: string) => void;
}

export default function CustomKeyboard({ onSelect }: Props) {
  const [activeCategory, setActiveCategory] = useState("smileys");
  const [recent, setRecent] = useState<string[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);
  const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setRecent(getRecent());
    // If recent is empty, start on smileys
    const r = getRecent();
    if (r.length === 0) setActiveCategory("smileys");
    else setActiveCategory("recent");
  }, []);

  function handleSelect(emoji: string) {
    addRecent(emoji);
    setRecent(getRecent());
    onSelect(emoji);
  }

  function scrollToCategory(id: string) {
    setActiveCategory(id);
    const el = categoryRefs.current[id];
    if (el && gridRef.current) {
      gridRef.current.scrollTo({ top: el.offsetTop - 8, behavior: "smooth" });
    }
  }

  const categories = CATEGORIES.map(c =>
    c.id === "recent" ? { ...c, emojis: recent } : c
  ).filter(c => c.id !== "recent" || c.emojis.length > 0);

  return (
    <div style={{
      height: 300,
      display: "flex",
      flexDirection: "column",
      background: "var(--bg-card, #0A1628)",
      borderTop: "1px solid var(--border-strong, rgba(255,255,255,0.1))",
      borderRadius: "20px 20px 0 0",
      boxShadow: "0 -8px 40px rgba(0,0,0,0.4)",
      overflow: "hidden",
    }}>
      {/* Category tabs */}
      <div style={{
        display: "flex",
        gap: 2,
        padding: "8px 10px 6px",
        borderBottom: "1px solid var(--border-color, rgba(255,255,255,0.07))",
        overflowX: "auto",
        flexShrink: 0,
        scrollbarWidth: "none",
      }}>
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => scrollToCategory(cat.id)}
            title={cat.label}
            style={{
              flexShrink: 0,
              width: 36, height: 32,
              borderRadius: 8,
              border: "none",
              cursor: "pointer",
              fontSize: 18,
              display: "flex", alignItems: "center", justifyContent: "center",
              background: activeCategory === cat.id
                ? "rgba(212,168,32,0.2)"
                : "transparent",
              transition: "background 0.15s",
              position: "relative",
            }}
          >
            {cat.icon}
            {activeCategory === cat.id && (
              <div style={{
                position: "absolute", bottom: 0, left: "50%", transform: "translateX(-50%)",
                width: 16, height: 2, borderRadius: 1,
                background: "#D4A820",
              }} />
            )}
          </button>
        ))}
      </div>

      {/* Emoji grid — scrollable */}
      <div
        ref={gridRef}
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "6px 6px 12px",
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(255,255,255,0.1) transparent",
        }}
        onScroll={() => {
          // Update active category based on scroll position
          if (!gridRef.current) return;
          const scrollTop = gridRef.current.scrollTop;
          for (const [id, el] of Object.entries(categoryRefs.current)) {
            if (!el) continue;
            if (el.offsetTop - 10 <= scrollTop) setActiveCategory(id);
          }
        }}
      >
        {categories.map(cat => (
          <div
            key={cat.id}
            ref={el => { categoryRefs.current[cat.id] = el; }}
          >
            {/* Category label */}
            <div style={{
              fontSize: 10,
              fontWeight: 700,
              color: "var(--text-muted, rgba(255,255,255,0.4))",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              padding: "6px 6px 4px",
            }}>
              {cat.label}
            </div>
            {/* Emoji grid */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(38px, 1fr))",
              gap: 2,
            }}>
              {cat.emojis.map((emoji, i) => (
                <button
                  key={`${cat.id}-${i}`}
                  onClick={() => handleSelect(emoji)}
                  style={{
                    width: 38, height: 38,
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    fontSize: 22,
                    borderRadius: 6,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "background 0.1s",
                    userSelect: "none",
                    WebkitUserSelect: "none",
                  }}
                  onMouseOver={e => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")}
                  onMouseOut={e => (e.currentTarget.style.background = "transparent")}
                  onTouchStart={e => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")}
                  onTouchEnd={e => (e.currentTarget.style.background = "transparent")}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <style>{`
        [data-theme="light"] .ck-tab-bar { border-bottom-color: rgba(0,0,0,0.08) !important; }
        [data-theme="light"] .ck-cat-label { color: rgba(5,13,24,0.45) !important; }
        [data-theme="light"] .ck-emoji:hover { background: rgba(0,0,0,0.06) !important; }
      `}</style>
    </div>
  );
}
