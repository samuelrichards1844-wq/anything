"use client";
import { useState, useRef, useEffect } from "react";
import { Plus, Mic, Square, Play, Pause } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface ChatInputBarProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onVoiceNote?: (url: string) => void;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  placeholder?: string;
  disabled?: boolean;
  giftButton?: React.ReactNode;
  autoFocus?: boolean;
}

type RecState = "idle" | "recording" | "uploading";

export default function ChatInputBar({
  value, onChange, onSend, onVoiceNote,
  onTypingStart, onTypingStop,
  placeholder = "Type a message…",
  disabled = false,
  giftButton,
  autoFocus = false,
}: ChatInputBarProps) {
  const textareaRef   = useRef<HTMLTextAreaElement>(null);
  const typingRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasTypingRef  = useRef(false);

  const [recState,   setRecState]   = useState<RecState>("idle");
  const [recSeconds, setRecSeconds] = useState(0);
  const recRef    = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }, [value]);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    onChange(e.target.value);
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

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setRecState("uploading");
        const url = await uploadBlob(blob);
        if (timerRef.current) clearInterval(timerRef.current);
        setRecState("idle");
        setRecSeconds(0);
        if (url) onVoiceNote?.(url);
      };
      mr.start();
      recRef.current = mr;
      setRecState("recording");
      timerRef.current = setInterval(() => setRecSeconds(s => s + 1), 1000);
    } catch {
      // mic permission denied — silently ignore
    }
  }

  function stopRecording() {
    if (timerRef.current) clearInterval(timerRef.current);
    recRef.current?.stop();
  }

  async function uploadBlob(blob: Blob): Promise<string | null> {
    try {
      const sb = createClient();
      const path = `voice_${Date.now()}_${Math.random().toString(36).slice(2)}.webm`;
      const { data, error } = await sb.storage.from("voice-notes").upload(path, blob, {
        contentType: "audio/webm",
        upsert: false,
      });
      if (error || !data) return null;
      const { data: { publicUrl } } = sb.storage.from("voice-notes").getPublicUrl(data.path);
      return publicUrl;
    } catch {
      return null;
    }
  }

  function fmtSecs(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  const hasContent = value.trim().length > 0;

  return (
    <div style={{ flexShrink: 0 }}>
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

        {/* Textarea wrapper — mic lives inside at far right */}
        <div style={{ flex: 1, position: "relative" }}>
          {recState === "idle" ? (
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
                resize: "none", fontFamily: "system-ui, -apple-system, sans-serif",
                lineHeight: 1.5, maxHeight: 120, overflowY: "auto",
                outline: "none", boxSizing: "border-box",
              }}
            />
          ) : (
            <div style={{
              display: "flex", alignItems: "center", gap: 8,
              padding: "9px 14px",
              background: "var(--bg-input)",
              border: `1px solid ${recState === "recording" ? "rgba(239,68,68,0.4)" : "rgba(255,255,255,0.12)"}`,
              borderRadius: 24, height: 42,
            }}>
              {recState === "recording" && (
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#EF4444", flexShrink: 0, animation: "rec-pulse 1s ease-in-out infinite" }} />
              )}
              <span style={{ fontSize: 13, color: recState === "recording" ? "#EF4444" : "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif", flex: 1 }}>
                {recState === "recording" ? `Recording… ${fmtSecs(recSeconds)}` : "Uploading…"}
              </span>
            </div>
          )}

          {/* Mic toggle — inside textarea, far right */}
          {recState !== "uploading" && (
            <button
              onClick={recState === "idle" ? startRecording : stopRecording}
              style={{
                position: "absolute", right: 8, bottom: 7,
                width: 26, height: 26, borderRadius: "50%",
                background: recState === "recording" ? "rgba(239,68,68,0.18)" : "transparent",
                border: "none", cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center",
                transition: "background 0.15s",
                color: recState === "recording" ? "#EF4444" : "var(--text-muted)",
              }}
            >
              {recState === "recording"
                ? <Square size={14} strokeWidth={2} fill="currentColor" />
                : <Mic size={15} strokeWidth={2} />
              }
            </button>
          )}
        </div>

        {/* Send */}
        <button
          onClick={doSend}
          disabled={!hasContent || disabled || recState !== "idle"}
          style={{
            flexShrink: 0, width: 38, height: 38, borderRadius: "50%",
            border: "none",
            cursor: hasContent && !disabled && recState === "idle" ? "pointer" : "default",
            background: hasContent && !disabled && recState === "idle"
              ? "linear-gradient(135deg,#D4A820,#F0C93A)"
              : "var(--bg-card-hover)",
            color: hasContent && !disabled && recState === "idle" ? "#050D18" : "var(--text-disabled)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 15, transition: "all 0.18s",
            transform: hasContent && !disabled && recState === "idle" ? "scale(1.05)" : "scale(1)",
          }}
        >
          ➤
        </button>
      </div>

      <style>{`
        textarea::placeholder { color: var(--text-placeholder, rgba(255,255,255,0.28)) !important; }
        @keyframes rec-pulse {
          0%,100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  );
}
