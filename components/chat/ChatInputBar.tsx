"use client";
import { useState, useRef, useEffect } from "react";
import EmojiPicker from "./EmojiPicker";

interface ChatInputBarProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  placeholder?: string;
  disabled?: boolean;
  giftButton?: React.ReactNode;
}

export default function ChatInputBar({
  value, onChange, onSend,
  onTypingStart, onTypingStop,
  placeholder = "Type a message…",
  disabled = false,
  giftButton,
}: ChatInputBarProps) {
  const [showEmoji, setShowEmoji] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cursorRef   = useRef({ start: 0, end: 0 });
  const typingRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasTypingRef = useRef(false);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }, [value]);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    onChange(e.target.value);
    if (showEmoji) setShowEmoji(false);

    // Typing presence signals
    if (!wasTypingRef.current) {
      wasTypingRef.current = true;
      onTypingStart?.();
    }
    if (typingRef.current) clearTimeout(typingRef.current);
    typingRef.current = setTimeout(() => {
      wasTypingRef.current = false;
      onTypingStop?.();
    }, 2000);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && window.innerWidth > 768) {
      e.preventDefault();
      doSend();
    }
  }

  function doSend() {
    if (typingRef.current) clearTimeout(typingRef.current);
    wasTypingRef.current = false;
    onTypingStop?.();
    onSend();
  }

  function openEmoji() {
    const ta = textareaRef.current;
    if (ta) cursorRef.current = { start: ta.selectionStart, end: ta.selectionEnd };
    setShowEmoji(true);
  }

  function insertEmoji(emoji: string) {
    const { start, end } = cursorRef.current;
    const newVal = value.slice(0, start) + emoji + value.slice(end);
    onChange(newVal);
    const newPos = start + emoji.length;
    cursorRef.current = { start: newPos, end: newPos };
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.selectionStart = newPos;
        textareaRef.current.selectionEnd   = newPos;
      }
    });
  }

  const hasContent = value.trim().length > 0;

  return (
    <div style={{ flexShrink: 0, position: "relative" }}>
      {/* Emoji picker bottom sheet */}
      {showEmoji && (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 99 }}
            onClick={() => setShowEmoji(false)}
          />
          <div style={{
            position: "absolute", bottom: "100%", left: 0, right: 0, zIndex: 100,
            animation: "cib-slide-up 0.2s ease",
          }}>
            <EmojiPicker onSelect={insertEmoji} />
          </div>
        </>
      )}

      {/* Bar */}
      <div style={{
        display: "flex", alignItems: "flex-end", gap: 8,
        padding: "10px 12px",
        paddingBottom: "max(10px, calc(10px + env(safe-area-inset-bottom, 0px)))",
        background: "var(--bg-card, #0A1628)",
        borderTop: "1px solid var(--border-color, rgba(255,255,255,0.08))",
      }}>
        {/* Gift button slot (DM only) */}
        {giftButton}

        {/* Emoji toggle */}
        <button
          onClick={openEmoji}
          style={{
            flexShrink: 0, width: 36, height: 36, borderRadius: "50%",
            background: showEmoji ? "rgba(240,201,58,0.15)" : "transparent",
            border: "none", cursor: "pointer", fontSize: 20,
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "background 0.15s",
          }}
        >
          😊
        </button>

        {/* Attachment (placeholder) */}
        <button style={{
          flexShrink: 0, width: 36, height: 36, borderRadius: "50%",
          background: "transparent", border: "none", cursor: "pointer",
          fontSize: 20, opacity: 0.4,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          📎
        </button>

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          rows={1}
          style={{
            flex: 1, padding: "9px 14px",
            background: "var(--input-bg, rgba(255,255,255,0.06))",
            border: "1px solid var(--input-border, rgba(255,255,255,0.1))",
            borderRadius: 24, color: "var(--text-primary, white)", fontSize: 14,
            resize: "none", fontFamily: "DM Sans, sans-serif",
            lineHeight: 1.5, maxHeight: 120, overflowY: "auto",
            outline: "none",
          }}
        />

        {/* Send button */}
        <button
          onClick={doSend}
          disabled={!hasContent || disabled}
          style={{
            flexShrink: 0, width: 38, height: 38, borderRadius: "50%",
            border: "none",
            cursor: hasContent && !disabled ? "pointer" : "default",
            background: hasContent && !disabled
              ? "linear-gradient(135deg,#D4A820,#F0C93A)"
              : "rgba(255,255,255,0.08)",
            color: hasContent && !disabled ? "#050D18" : "rgba(255,255,255,0.25)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 15, transition: "all 0.18s",
            transform: hasContent && !disabled ? "scale(1.05)" : "scale(1)",
          }}
        >
          ➤
        </button>
      </div>

      <style>{`
        @keyframes cib-slide-up {
          from { transform: translateY(8px); opacity: 0; }
          to   { transform: translateY(0);   opacity: 1; }
        }
        textarea::placeholder { color: rgba(255,255,255,0.3) !important; }
        @media (max-width: 768px) {
          textarea { font-size: 16px !important; }
        }
      `}</style>
    </div>
  );
}
