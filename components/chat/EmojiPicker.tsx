"use client";
import dynamic from "next/dynamic";

const EmojiPickerReact = dynamic(() => import("emoji-picker-react"), { ssr: false });

interface Props {
  onSelect: (emoji: string) => void;
}

export default function EmojiPicker({ onSelect }: Props) {
  return (
    <div style={{
      height: 280,
      borderRadius: "20px 20px 0 0",
      overflow: "hidden",
      background: "var(--bg-card, #0A1628)",
      borderTop: "1px solid var(--border-strong, rgba(255,255,255,0.1))",
      boxShadow: "0 -8px 40px rgba(0,0,0,0.5)",
    }}>
      <EmojiPickerReact
        onEmojiClick={(data) => onSelect(data.emoji)}
        theme={"dark" as any}
        width="100%"
        height={280}
        searchPlaceholder="Search emoji…"
        skinTonesDisabled
        lazyLoadEmojis
      />
      <style>{`
        .epr-main {
          --epr-bg-color: #0A1628 !important;
          --epr-category-label-bg-color: #080F1C !important;
          --epr-hover-bg-color: rgba(255,255,255,0.08) !important;
          --epr-focus-bg-color: rgba(255,255,255,0.1) !important;
          --epr-highlight-color: #D4A820 !important;
          --epr-search-input-bg-color: rgba(255,255,255,0.06) !important;
          --epr-search-border-color: rgba(255,255,255,0.12) !important;
          --epr-text-color: rgba(255,255,255,0.8) !important;
          --epr-category-icon-active-color: #D4A820 !important;
          border: none !important;
          border-radius: 0 !important;
        }
        .epr-search-container input {
          color: white !important;
          font-family: system-ui, -apple-system, sans-serif !important;
        }
      `}</style>
    </div>
  );
}
