"use client";
import { useState, useRef, useEffect } from "react";
import { Plus } from "lucide-react";
import CustomKeyboard from "./CustomKeyboard";

interface ChatInputBarProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  placeholder?: string;
  disabled?: boolean;
  giftButton?: React.ReactNode;
  autoFocus?: boolean;
}

export default function ChatInputBar({
  value, onChange, onSend,
  onTypingStart, onTypingStop,
  placeholder = "Type a message…",
  disabled = false,
  giftButton,
  autoFocus = false,
}: ChatInputBarProps) {
  const [showEmoji, setShowEmoji] = useState(false);
  const containerRef  = useRef<HTMLDivElement>(null);
  const textareaRef   = useRef<HTMLTextAreaElement>(null);
  const cursorRef     = useRef({ start: 0, end: 0 });
  const typingRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasTypingRef  = useRef(false);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }, [value]);

  // Close keyboard on outside tap
  useEffect(() => {
    if (!showEmoji) return;
    function handlePointerDown(e: PointerEvent) {
      if (!containerRef.current?.contains(e.target as Node)) {
        setShowEmoji(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [showEmoji]);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    onChange(e.target.value);
    // Typing presence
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
    setShowEmoji(false);
    onSend();
  }

  function toggleEmoji() {
    const ta = textareaRef.current;
    if (ta && !showEmoji) {
      cursorRef.current = { start: ta.selectionStart, end: ta.selectionEnd };
    }
    setShowEmoji(v => !v);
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
    <div ref={containerRef} style={{ flexShrink: 0 }}>

      {/* ── Input bar ── */}
      <div style={{
        display: "flex", alignItems: "flex-end", gap: 8,
        padding: "10px 12px",
        paddingBottom: "max(10px, calc(10px + env(safe-area-inset-bottom, 0px)))",
        background: "var(--bg-card)",
        borderTop: "1px solid var(--border-subtle)",
      }}>
        {giftButton}

        {/* Plus / attachment */}
        <button style={{
          flexShrink: 0, width: 36, height: 36, borderRadius: "50%",
          background: "var(--bg-input)", border: "1px solid var(--border-default)",
          cursor: "pointer", color: "var(--text-muted)",
          display: "flex", alignItems: "center", justifyContent: "center",
          transition: "background 0.15s",
        }}>
          <Plus size={17} strokeWidth={2.2} />
        </button>

        {/* Textarea wrapper — emoji lives inside at far right */}
        <div style={{ flex: 1, position: "relative" }}>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={placeholder}
            autoFocus={autoFocus}
            rows={1}
            style={{
              width: "100%", padding: "9px 38px 9px 14px",
              background: "var(--bg-input)",
              border: "1px solid var(--border-default)",
              borderRadius: 24, color: "var(--text-primary)", fontSize: 14,
              resize: "none", fontFamily: "DM Sans, sans-serif",
              lineHeight: 1.5, maxHeight: 120, overflowY: "auto",
              outline: "none", boxSizing: "border-box",
            }}
          />
          {/* Emoji toggle — inside textarea, far right */}
          <button
            onClick={toggleEmoji}
            style={{
              position: "absolute", right: 8, bottom: 7,
              width: 26, height: 26, borderRadius: "50%",
              background: showEmoji ? "rgba(240,201,58,0.18)" : "transparent",
              border: "none", cursor: "pointer", fontSize: 16,
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "background 0.15s",
            }}
          >
            {showEmoji ? "⌨️" : "😊"}
          </button>
        </div>

        {/* Send */}
        <button
          onClick={doSend}
          disabled={!hasContent || disabled}
          style={{
            flexShrink: 0, width: 38, height: 38, borderRadius: "50%",
            border: "none",
            cursor: hasContent && !disabled ? "pointer" : "default",
            background: hasContent && !disabled
              ? "linear-gradient(135deg,#D4A820,#F0C93A)"
              : "var(--bg-card-hover)",
            color: hasContent && !disabled ? "#050D18" : "var(--text-disabled)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 15, transition: "all 0.18s",
            transform: hasContent && !disabled ? "scale(1.05)" : "scale(1)",
          }}
        >
          ➤
        </button>
      </div>

      {/* ── Custom keyboard — in-flow, no layout shift ── */}
      {showEmoji && (
        <div style={{ animation: "cib-slide-up 0.18s ease" }}>
          <CustomKeyboard onSelect={insertEmoji} />
        </div>
      )}

      <style>{`
        @keyframes cib-slide-up {
          from { transform: translateY(12px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        textarea::placeholder { color: var(--text-placeholder, rgba(255,255,255,0.28)) !important; }
      `}</style>
    </div>
  );
}
