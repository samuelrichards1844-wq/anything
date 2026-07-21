"use client";
import { useState, useRef, useEffect } from "react";
import { Plus, Mic, Send, Trash2, Pause, Play, Lock, ChevronUp, ChevronLeft, Image as ImageIcon, Camera, FileText, BarChart2, Calendar, ArrowLeft, X as XIcon } from "lucide-react";
import { createPortal } from "react-dom";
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
  isMod?: boolean;
  onMediaSend?: (url: string, type: "image" | "document", fileName?: string) => void;
  onPollCreate?: (question: string, options: string[]) => void;
  onEventCreate?: (evt: { title: string; date: string; time: string; location: string; description: string }) => void;
}

type RecMode = "idle" | "holding" | "locked" | "paused";

export default function ChatInputBar({
  value, onChange, onSend, onVoiceNote,
  onTypingStart, onTypingStop,
  placeholder = "Type a message…",
  disabled = false,
  giftButton,
  autoFocus = false,
  isMod = false,
  onMediaSend,
  onPollCreate,
  onEventCreate,
}: ChatInputBarProps) {
  const textareaRef  = useRef<HTMLTextAreaElement>(null);
  const typingRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasTypingRef = useRef(false);

  const [recMode, setRecMode]     = useState<RecMode>("idle");
  const [recSecs, setRecSecs]     = useState(0);
  const [pbPlaying, setPbPlaying] = useState(false);

  const [attachOpen, setAttachOpen] = useState(false);
  const [attachView, setAttachView] = useState<"home" | "poll" | "event">("home");
  const [uploading,  setUploading]  = useState(false);
  const [pollQ,    setPollQ]    = useState("");
  const [pollOpts, setPollOpts] = useState(["", ""]);
  const [evtTitle, setEvtTitle] = useState("");
  const [evtDate,  setEvtDate]  = useState("");
  const [evtTime,  setEvtTime]  = useState("");
  const [evtLoc,   setEvtLoc]   = useState("");
  const [evtDesc,  setEvtDesc]  = useState("");

  const photoRef  = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const docRef    = useRef<HTMLInputElement>(null);

  const mrRef      = useRef<MediaRecorder | null>(null);
  const streamRef  = useRef<MediaStream | null>(null);
  const chunksRef  = useRef<Blob[]>([]);
  const timerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const pbUrlRef   = useRef<string | null>(null);
  const pbAudioRef = useRef<HTMLAudioElement | null>(null);
  const holdRef    = useRef<{ x: number; y: number; started: boolean } | null>(null);
  const holdPendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animation — direct DOM updates (no re-renders)
  const ring1Ref = useRef<HTMLDivElement>(null);
  const ring2Ref = useRef<HTMLDivElement>(null);
  const ring3Ref = useRef<HTMLDivElement>(null);
  const barRefs  = useRef<(HTMLDivElement | null)[]>([]);
  const animRef  = useRef<number | null>(null);
  const analyserRef  = useRef<AnalyserNode | null>(null);
  const audioCtxRef  = useRef<AudioContext | null>(null);
  const bufRef       = useRef<Uint8Array | null>(null);
  const mimeTypeRef  = useRef<string>("");
  const cancelHintRef = useRef<HTMLSpanElement>(null);
  const lockHintRef   = useRef<HTMLSpanElement>(null);
  const micBtnWrapRef = useRef<HTMLDivElement>(null);
  const permGrantedRef = useRef(false);
  const micScreenPos    = useRef<{ cx: number; cy: number } | null>(null);
  const lockOverlayRef  = useRef<HTMLDivElement>(null);
  const cancelOverlayRef = useRef<HTMLDivElement>(null);

  // ── Auto-resize textarea ─────────────────────────────────────────────────
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }, [value]);

  // ── Close attach tray on outside click ──────────────────────────────────
  useEffect(() => {
    if (!attachOpen) return;
    function onOutside() { setAttachOpen(false); setAttachView("home"); }
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [attachOpen]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      _stopTimer();
      _stopAnalyser();
      if (mrRef.current && mrRef.current.state !== "inactive") {
        mrRef.current.onstop = null;
        try { mrRef.current.stop(); } catch {}
      }
      streamRef.current?.getTracks().forEach(t => t.stop());
      if (pbUrlRef.current) URL.revokeObjectURL(pbUrlRef.current);
      if (holdPendingRef.current) clearTimeout(holdPendingRef.current);
    };
  }, []);

  // ── Internals ────────────────────────────────────────────────────────────

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>, type: "image" | "document") {
    const file = e.target.files?.[0];
    if (!file || !onMediaSend) return;
    setUploading(true);
    setAttachOpen(false);
    const sb = createClient();
    const ext = file.name.split(".").pop() ?? "bin";
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await sb.storage.from("chat-media").upload(path, file);
    if (!error) {
      const { data } = sb.storage.from("chat-media").getPublicUrl(path);
      onMediaSend(data.publicUrl, type, file.name);
    }
    setUploading(false);
    e.target.value = "";
  }

  function _stopTimer() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  function _stopAnalyser() {
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    analyserRef.current = null;
    bufRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }

  function requestMicPermission() {
    if (permGrantedRef.current) return;
    navigator.mediaDevices?.getUserMedia({ audio: true })
      .then(s => { s.getTracks().forEach(t => t.stop()); permGrantedRef.current = true; })
      .catch(() => {});
  }

  function _resetRings() {
    for (const r of [ring1Ref, ring2Ref, ring3Ref]) {
      if (r.current) { r.current.style.transform = "scale(1)"; r.current.style.opacity = "0"; }
    }
  }

  function _startIdleRingAnim() {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    let phase = 0;
    function tick() {
      phase += 0.055;
      const v = 0.35 + 0.35 * Math.sin(phase);
      if (ring1Ref.current) { ring1Ref.current.style.transform = `scale(${1 + v * 0.28})`; ring1Ref.current.style.opacity = String(+(0.35 + v * 0.45).toFixed(2)); }
      if (ring2Ref.current) { ring2Ref.current.style.transform = `scale(${1 + v * 0.5})`; ring2Ref.current.style.opacity = String(+(0.2 + v * 0.32).toFixed(2)); }
      if (ring3Ref.current) { ring3Ref.current.style.transform = `scale(${1 + v * 0.75})`; ring3Ref.current.style.opacity = String(+(0.1 + v * 0.2).toFixed(2)); }
      animRef.current = requestAnimationFrame(tick);
    }
    animRef.current = requestAnimationFrame(tick);
  }

  function _startAnalyser(stream: MediaStream) {
    _stopAnalyser();
    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyserRef.current = analyser;
      const buf = new Uint8Array(analyser.frequencyBinCount);
      bufRef.current = buf;
      ctx.createMediaStreamSource(stream).connect(analyser);

      let phase = 0;
      function tick() {
        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((s, v) => s + v, 0) / buf.length;
        const vol = Math.min(avg / 70, 1);

        // Idle pulse keeps a gentle base oscillation at ~0.7 Hz
        phase += 0.045;
        const idle = 0.18 + 0.12 * Math.sin(phase);
        const lvl = Math.max(vol, idle);

        // Ripple rings
        if (ring1Ref.current) {
          ring1Ref.current.style.transform = `scale(${1 + lvl * 0.45})`;
          ring1Ref.current.style.opacity = String(Math.max(0.75 - lvl * 0.2, 0.15));
        }
        if (ring2Ref.current) {
          ring2Ref.current.style.transform = `scale(${1 + lvl * 0.9})`;
          ring2Ref.current.style.opacity = String(Math.max(0.52 - lvl * 0.2, 0.07));
        }
        if (ring3Ref.current) {
          ring3Ref.current.style.transform = `scale(${1 + lvl * 1.4})`;
          ring3Ref.current.style.opacity = String(Math.max(0.32 - lvl * 0.12, 0.03));
        }

        // Waveform bars — use slices of the frequency spectrum
        const bLen = buf.length;
        const slices = [
          [0, Math.floor(bLen * 0.10)],
          [Math.floor(bLen * 0.10), Math.floor(bLen * 0.22)],
          [Math.floor(bLen * 0.22), Math.floor(bLen * 0.40)],
          [Math.floor(bLen * 0.40), Math.floor(bLen * 0.62)],
          [Math.floor(bLen * 0.62), Math.floor(bLen * 0.80)],
        ] as [number, number][];
        const bases = [10, 14, 18, 14, 10];
        barRefs.current.forEach((el, i) => {
          if (!el) return;
          const [s, e] = slices[i];
          let sum = 0;
          for (let j = s; j < e; j++) sum += buf[j];
          const bVol = sum / Math.max(e - s, 1) / 255;
          el.style.height = Math.max(4, bases[i] * 0.35 + bVol * bases[i]) + "px";
        });

        animRef.current = requestAnimationFrame(tick);
      }
      tick();
    } catch {}
  }

  async function _startRecording(): Promise<boolean> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // If user released before getUserMedia resolved, abort cleanly
      if (!holdRef.current) { stream.getTracks().forEach(t => t.stop()); return false; }
      streamRef.current = stream;
      chunksRef.current = [];
      const mime = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find(m => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
      mimeTypeRef.current = mime;
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.start(80);
      mrRef.current = mr;
      _startAnalyser(stream);
      _stopTimer();
      timerRef.current = setInterval(() => setRecSecs(s => s + 1), 1000);
      return true;
    } catch {
      return false;
    }
  }

  function _stopStream() {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    _stopAnalyser();
    _stopTimer();
    _resetRings();
  }

  async function finishAndSend() {
    const mr = mrRef.current;
    if (!mr || mr.state === "inactive") return;
    await new Promise<void>(resolve => {
      mr.onstop = async () => {
        _stopStream();
        const mime = mimeTypeRef.current || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        if (pbUrlRef.current) { URL.revokeObjectURL(pbUrlRef.current); pbUrlRef.current = null; }
        setRecMode("idle");
        setRecSecs(0);
        setPbPlaying(false);
        resolve();
        const url = await _uploadBlob(blob);
        if (url) onVoiceNote?.(url);
      };
      if (mr.state === "paused") { try { mr.resume(); } catch {} }
      mr.stop();
    });
  }

  function _resetSwipeHints() {
    if (cancelHintRef.current) { cancelHintRef.current.style.color = ""; cancelHintRef.current.style.transform = ""; }
    if (lockHintRef.current)   { lockHintRef.current.style.color   = ""; lockHintRef.current.style.transform   = ""; }
    if (micBtnWrapRef.current) micBtnWrapRef.current.style.transform = "";
    if (lockOverlayRef.current)   { lockOverlayRef.current.style.opacity = "0.6"; lockOverlayRef.current.style.transform = "translateX(-50%)"; }
    if (cancelOverlayRef.current) { cancelOverlayRef.current.style.opacity = "0.6"; cancelOverlayRef.current.style.transform = "translateY(-50%)"; }
  }

  function cancelRecording() {
    if (holdPendingRef.current) { clearTimeout(holdPendingRef.current); holdPendingRef.current = null; }
    holdRef.current = null;
    _resetSwipeHints();
    const mr = mrRef.current;
    if (mr && mr.state !== "inactive") {
      mr.onstop = null;
      try { mr.stop(); } catch {}
    }
    _stopStream();
    mrRef.current = null;
    chunksRef.current = [];
    if (pbUrlRef.current) { URL.revokeObjectURL(pbUrlRef.current); pbUrlRef.current = null; }
    if (pbAudioRef.current) { pbAudioRef.current.pause(); }
    setPbPlaying(false);
    setRecMode("idle");
    setRecSecs(0);
  }

  function pauseRecording() {
    const mr = mrRef.current;
    if (!mr) return;
    try { if (mr.state === "recording") mr.pause(); } catch {}
    _stopAnalyser();
    _stopTimer();
    _resetRings();
    if (pbUrlRef.current) URL.revokeObjectURL(pbUrlRef.current);
    if (chunksRef.current.length > 0) {
      const blob = new Blob(chunksRef.current, { type: mimeTypeRef.current || "audio/webm" });
      pbUrlRef.current = URL.createObjectURL(blob);
    }
    setRecMode("paused");
  }

  function resumeRecording() {
    const mr = mrRef.current;
    if (!mr) return;
    if (pbAudioRef.current) { pbAudioRef.current.pause(); pbAudioRef.current.currentTime = 0; }
    setPbPlaying(false);
    try { if (mr.state === "paused") mr.resume(); } catch {}
    if (streamRef.current) _startAnalyser(streamRef.current);
    _stopTimer();
    timerRef.current = setInterval(() => setRecSecs(s => s + 1), 1000);
    setRecMode("locked");
  }

  function togglePlayback() {
    const a = pbAudioRef.current;
    if (!a || !pbUrlRef.current) return;
    if (pbPlaying) {
      a.pause();
      setPbPlaying(false);
    } else {
      a.src = pbUrlRef.current;
      a.play().catch(() => {});
      setPbPlaying(true);
    }
  }

  async function _uploadBlob(blob: Blob): Promise<string | null> {
    try {
      const sb = createClient();
      const mime = mimeTypeRef.current || "audio/webm";
      const ext  = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
      const path = `voice_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { data, error } = await sb.storage.from("voice-notes").upload(path, blob, {
        contentType: mime, upsert: false,
      });
      if (error || !data) return null;
      return sb.storage.from("voice-notes").getPublicUrl(data.path).data.publicUrl;
    } catch { return null; }
  }

  // ── Typing ───────────────────────────────────────────────────────────────

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    onChange(e.target.value);
    if (!wasTypingRef.current) { wasTypingRef.current = true; onTypingStart?.(); }
    if (typingRef.current) clearTimeout(typingRef.current);
    typingRef.current = setTimeout(() => { wasTypingRef.current = false; onTypingStop?.(); }, 2000);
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

  // ── Mic press-hold gesture ────────────────────────────────────────────────

  function onMicPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (disabled || recMode !== "idle") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    holdRef.current = { x: e.clientX, y: e.clientY, started: false };
    const rect = micBtnWrapRef.current?.getBoundingClientRect();
    if (rect) micScreenPos.current = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
    requestMicPermission();
    _startIdleRingAnim();
    holdPendingRef.current = setTimeout(async () => {
      holdPendingRef.current = null;
      if (!holdRef.current) return;
      const ok = await _startRecording();
      if (ok && holdRef.current) {
        holdRef.current.started = true;
        setRecMode("holding");
        setRecSecs(0);
      }
    }, 60);
  }

  function onMicPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const h = holdRef.current;
    if (!h || !h.started) return;
    const dx = e.clientX - h.x;
    const dy = e.clientY - h.y;

    // Live visual feedback — direct DOM (no re-renders)
    const cancelPct = Math.min(Math.max(-dx, 0) / 100, 1);
    const lockPct   = Math.min(Math.max(-dy, 0) / 100, 1);
    if (lockOverlayRef.current) {
      lockOverlayRef.current.style.opacity = String(+(0.5 + lockPct * 0.5).toFixed(2));
      lockOverlayRef.current.style.transform = `translateX(-50%) translateY(${-lockPct * 14}px)`;
    }
    if (cancelOverlayRef.current) {
      cancelOverlayRef.current.style.opacity = String(+(0.5 + cancelPct * 0.5).toFixed(2));
      cancelOverlayRef.current.style.transform = `translateY(-50%) translateX(${-cancelPct * 14}px)`;
    }
    if (micBtnWrapRef.current) {
      const mx = dx < 0 ? Math.max(dx * 0.85, -90) : 0;
      const my = dy < 0 ? Math.max(dy * 0.85, -90) : 0;
      micBtnWrapRef.current.style.transform = `translate(${mx}px,${my}px)`;
    }

    if (dx < -100) {
      holdRef.current = null;
      _resetSwipeHints();
      cancelRecording();
    } else if (dy < -100) {
      holdRef.current = null;
      _resetSwipeHints();
      setRecMode("locked");
    }
  }

  function onMicPointerUp() {
    if (holdPendingRef.current) {
      clearTimeout(holdPendingRef.current);
      holdPendingRef.current = null;
    }
    const h = holdRef.current;
    holdRef.current = null;
    _resetSwipeHints();
    if (!h || !h.started) return;
    // Released without locking → send immediately
    finishAndSend();
  }

  function fmtSecs(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  const hasText  = value.trim().length > 0;
  const isLocked = recMode === "locked" || recMode === "paused";

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div style={{ flexShrink: 0, position: "relative" }}>

      {isLocked ? (
        /* ══ LOCKED / PAUSED STATE ══ */
        <div style={{
          display: "flex", alignItems: "center", gap: 10,
          padding: "10px 14px",
          paddingBottom: "max(10px, calc(10px + env(safe-area-inset-bottom, 0px)))",
          background: "var(--bg-card)",
          borderTop: "1px solid var(--border-subtle)",
        }}>

          {/* Delete */}
          <button
            onClick={cancelRecording}
            style={{ flexShrink: 0, width: 44, height: 44, borderRadius: "50%", border: "none", cursor: "pointer", background: "rgba(239,68,68,0.1)", display: "flex", alignItems: "center", justifyContent: "center", color: "#EF4444" }}
          >
            <Trash2 size={19} strokeWidth={2} />
          </button>

          {/* Timer + waveform */}
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8 }}>
            {recMode === "locked" && (
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#EF4444", flexShrink: 0, animation: "rec-pulse 1s ease-in-out infinite" }} />
            )}
            <span style={{ fontSize: 15, fontWeight: 700, color: recMode === "paused" ? "var(--text-secondary)" : "#EF4444", fontFamily: "system-ui, -apple-system, sans-serif", minWidth: 36, flexShrink: 0 }}>
              {fmtSecs(recSecs)}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
              {[0, 1, 2, 3, 4].map(i => (
                <div
                  key={i}
                  ref={el => { barRefs.current[i] = el; }}
                  style={{
                    width: 3, height: 8, borderRadius: 2,
                    background: recMode === "paused" ? "var(--text-muted)" : "#EF4444",
                    opacity: recMode === "paused" ? 0.45 : 0.85,
                    transition: "height 0.06s ease",
                  }}
                />
              ))}
            </div>
          </div>

          {/* Pause / Play */}
          <button
            onClick={recMode === "locked" ? pauseRecording : togglePlayback}
            style={{ flexShrink: 0, width: 44, height: 44, borderRadius: "50%", border: "none", cursor: "pointer", background: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-primary)" }}
          >
            {recMode === "locked"
              ? <Pause size={19} strokeWidth={2} />
              : pbPlaying ? <Pause size={19} strokeWidth={2} /> : <Play size={19} strokeWidth={2} />
            }
          </button>

          {/* Send (+ Mic-to-resume above when paused) */}
          <div style={{ position: "relative", flexShrink: 0 }}>
            {recMode === "paused" && (
              <button
                onClick={resumeRecording}
                style={{
                  position: "absolute", bottom: "calc(100% + 8px)", right: 0,
                  width: 44, height: 44, borderRadius: "50%",
                  border: "1.5px solid rgba(212,168,32,0.45)",
                  cursor: "pointer", background: "var(--bg-card)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "#D4A820",
                  animation: "cib-fade-up 0.15s ease",
                  boxShadow: "0 2px 14px rgba(0,0,0,0.18)",
                }}
              >
                <Mic size={19} strokeWidth={2} />
              </button>
            )}
            <button
              onClick={finishAndSend}
              style={{ width: 44, height: 44, borderRadius: "50%", border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", display: "flex", alignItems: "center", justifyContent: "center", color: "#050D18" }}
            >
              <Send size={19} strokeWidth={2.5} />
            </button>
          </div>

          <audio
            ref={pbAudioRef}
            onEnded={() => { setPbPlaying(false); if (pbAudioRef.current) pbAudioRef.current.currentTime = 0; }}
          />
        </div>

      ) : (
        /* ══ NORMAL / HOLDING STATE ══ */
        <div style={{
          display: "flex", alignItems: "flex-end", gap: 8,
          padding: "10px 12px",
          paddingBottom: "max(10px, calc(10px + env(safe-area-inset-bottom, 0px)))",
          background: "var(--bg-card)",
          borderTop: "1px solid var(--border-subtle)",
        }}>
          {giftButton}

          <button
            onPointerDown={e => e.stopPropagation()}
            onClick={() => { setAttachOpen(v => !v); if (attachOpen) setAttachView("home"); }}
            style={{ flexShrink: 0, width: 36, height: 36, borderRadius: "50%", background: attachOpen ? "rgba(212,168,32,0.15)" : "var(--bg-input)", border: `1px solid ${attachOpen ? "rgba(212,168,32,0.35)" : "var(--border-default)"}`, cursor: "pointer", color: attachOpen ? "#D4A820" : "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.15s" }}
          >
            <Plus size={17} strokeWidth={2.2} style={{ transform: attachOpen ? "rotate(45deg)" : "none", transition: "transform 0.2s" }} />
          </button>

          {/* Input area: uploading / recording / textarea */}
          {uploading ? (
            <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, padding: "9px 14px", background: "var(--bg-input)", border: "1px solid var(--border-default)", borderRadius: 24, height: 42 }}>
              <div style={{ width: 16, height: 16, borderRadius: "50%", border: "2px solid rgba(212,168,32,0.3)", borderTopColor: "#D4A820", animation: "spin 0.8s linear infinite", flexShrink: 0 }} />
              <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Uploading…</span>
            </div>
          ) : recMode === "holding" ? (
            <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, padding: "9px 14px", background: "var(--bg-input)", border: "1px solid rgba(239,68,68,0.4)", borderRadius: 24, height: 42, overflow: "hidden" }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#EF4444", flexShrink: 0, animation: "rec-pulse 1s ease-in-out infinite" }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#EF4444", fontFamily: "system-ui, -apple-system, sans-serif", flex: 1, whiteSpace: "nowrap" }}>
                Recording… {fmtSecs(recSecs)}
              </span>
            </div>
          ) : (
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
                flex: 1, padding: "9px 14px",
                background: "var(--bg-input)",
                border: "1px solid var(--border-default)",
                borderRadius: 24, color: "var(--text-primary)", fontSize: 14,
                resize: "none", fontFamily: "system-ui, -apple-system, sans-serif",
                lineHeight: 1.5, maxHeight: 120, overflowY: "auto",
                outline: "none", boxSizing: "border-box",
              }}
            />
          )}

          {/* Right button: Send (has text) or Mic */}
          {hasText && recMode === "idle" ? (
            <button
              onClick={doSend}
              disabled={disabled}
              style={{
                flexShrink: 0, width: 40, height: 40, borderRadius: "50%", border: "none",
                cursor: disabled ? "default" : "pointer",
                background: disabled ? "var(--bg-card-hover)" : "linear-gradient(135deg,#D4A820,#F0C93A)",
                color: disabled ? "var(--text-disabled)" : "#050D18",
                display: "flex", alignItems: "center", justifyContent: "center",
                transition: "all 0.18s", transform: "scale(1.05)",
              }}
            >
              <Send size={17} strokeWidth={2.5} />
            </button>
          ) : (
            /* Mic button with concentric ripple rings */
            <div ref={micBtnWrapRef} style={{ position: "relative", flexShrink: 0, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" }}>
              {/* Ring 1 — innermost */}
              <div ref={ring1Ref} style={{ position: "absolute", inset: -10, borderRadius: "50%", border: "2px solid rgba(239,68,68,0.65)", opacity: 0, transform: "scale(1)", pointerEvents: "none" }} />
              {/* Ring 2 */}
              <div ref={ring2Ref} style={{ position: "absolute", inset: -22, borderRadius: "50%", border: "1.5px solid rgba(239,68,68,0.45)", opacity: 0, transform: "scale(1)", pointerEvents: "none" }} />
              {/* Ring 3 — outermost */}
              <div ref={ring3Ref} style={{ position: "absolute", inset: -38, borderRadius: "50%", border: "1px solid rgba(239,68,68,0.25)", opacity: 0, transform: "scale(1)", pointerEvents: "none" }} />

              <button
                onPointerDown={onMicPointerDown}
                onPointerMove={onMicPointerMove}
                onPointerUp={onMicPointerUp}
                onPointerCancel={onMicPointerUp}
                onContextMenu={e => e.preventDefault()}
                style={{
                  width: 40, height: 40, borderRadius: "50%", border: "none",
                  cursor: "pointer",
                  background: recMode === "holding" ? "rgba(239,68,68,0.15)" : "var(--bg-card-hover)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: recMode === "holding" ? "#EF4444" : "var(--text-muted)",
                  transition: "background 0.15s, color 0.15s, transform 0.2s ease",
                  transform: recMode === "holding" ? "scale(1.55)" : "scale(1)",
                  touchAction: "none",
                  userSelect: "none",
                  WebkitUserSelect: "none",
                  WebkitTouchCallout: "none",
                  WebkitTapHighlightColor: "transparent",
                  position: "relative", zIndex: 1,
                }}
              >
                <Mic size={20} strokeWidth={2} />
              </button>
            </div>
          )}
        </div>
      )}

      <style>{`
        textarea::placeholder { color: var(--text-placeholder, rgba(255,255,255,0.28)) !important; }
        @keyframes rec-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.25; } }
        @keyframes cib-fade-up { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes cib-lock-arrow { 0%,100% { transform: translateY(0); opacity: 0.9; } 50% { transform: translateY(-5px); opacity: 0.35; } }
        @keyframes cib-cancel-arrow { 0%,100% { transform: translateX(0); opacity: 0.9; } 50% { transform: translateX(-5px); opacity: 0.35; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes cib-tray-up { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      <input ref={photoRef}  type="file" accept="image/*" style={{ display: "none" }} onChange={e => handleFileChange(e, "image")} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => handleFileChange(e, "image")} />
      <input ref={docRef}    type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv" style={{ display: "none" }} onChange={e => handleFileChange(e, "document")} />

      {/* Attach tray — portalled to body */}
      {typeof window !== "undefined" && attachOpen && createPortal(
        <div
          onPointerDown={e => e.stopPropagation()}
          style={{ position: "fixed", bottom: "calc(72px + env(safe-area-inset-bottom, 0px))", left: 0, right: 0, padding: "0 12px 12px", zIndex: 99998, animation: "cib-tray-up 0.18s ease" }}
        >
          <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 20, overflow: "hidden", boxShadow: "0 -4px 32px rgba(0,0,0,0.55)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }}>
            {attachView === "home" && (
              <div style={{ padding: 16 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
                  {([
                    { icon: <ImageIcon size={20} strokeWidth={1.5} />, label: "Photos",    action: () => { photoRef.current?.click(); setAttachOpen(false); } },
                    { icon: <Camera    size={20} strokeWidth={1.5} />, label: "Camera",    action: () => { cameraRef.current?.click(); setAttachOpen(false); } },
                    { icon: <FileText  size={20} strokeWidth={1.5} />, label: "Documents", action: () => { docRef.current?.click(); setAttachOpen(false); } },
                    { icon: <BarChart2 size={20} strokeWidth={1.5} />, label: "Poll",      action: () => setAttachView("poll") },
                    ...(isMod ? [{ icon: <Calendar size={20} strokeWidth={1.5} />, label: "Event", action: () => setAttachView("event") }] : []),
                  ] as { icon: React.ReactNode; label: string; action: () => void }[]).map(item => (
                    <button key={item.label} onClick={item.action} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "12px 6px", borderRadius: 14, border: "1px solid var(--border-subtle)", background: "var(--bg-input)", cursor: "pointer", color: "var(--text-primary)" }}>
                      {item.icon}
                      <span style={{ fontSize: 10, fontWeight: 600, color: "var(--text-secondary)" }}>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {attachView === "poll" && (
              <div style={{ padding: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                  <button onClick={() => setAttachView("home")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", padding: 0 }}>
                    <ArrowLeft size={18} strokeWidth={2} />
                  </button>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Create Poll</span>
                </div>
                <input value={pollQ} onChange={e => setPollQ(e.target.value)} placeholder="Ask a question…" style={{ width: "100%", padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 14, boxSizing: "border-box", marginBottom: 10, outline: "none" }} />
                {pollOpts.map((opt, idx) => (
                  <div key={idx} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <input value={opt} onChange={e => setPollOpts(o => o.map((x, i) => i === idx ? e.target.value : x))} placeholder={`Option ${idx + 1}`} style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 13, outline: "none" }} />
                    {pollOpts.length > 2 && (
                      <button onClick={() => setPollOpts(o => o.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 0, display: "flex" }}>
                        <XIcon size={15} strokeWidth={2} />
                      </button>
                    )}
                  </div>
                ))}
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  {pollOpts.length < 4 && (
                    <button onClick={() => setPollOpts(o => [...o, ""])} style={{ flex: 1, padding: "9px", borderRadius: 10, border: "1px dashed var(--border-default)", background: "transparent", cursor: "pointer", color: "var(--text-muted)", fontSize: 12, fontWeight: 600 }}>
                      + Add option
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const valid = pollQ.trim() && pollOpts.filter(o => o.trim()).length >= 2;
                      if (!valid || !onPollCreate) return;
                      onPollCreate(pollQ.trim(), pollOpts.filter(o => o.trim()));
                      setPollQ(""); setPollOpts(["", ""]); setAttachView("home"); setAttachOpen(false);
                    }}
                    style={{ flex: 1, padding: "9px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", cursor: "pointer", color: "#050D18", fontSize: 13, fontWeight: 700 }}
                  >
                    Send Poll
                  </button>
                </div>
              </div>
            )}
            {attachView === "event" && (
              <div style={{ padding: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                  <button onClick={() => setAttachView("home")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", padding: 0 }}>
                    <ArrowLeft size={18} strokeWidth={2} />
                  </button>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Create Event</span>
                </div>
                {([
                  { val: evtTitle, set: setEvtTitle, ph: "Event title *", type: "text" },
                  { val: evtDate,  set: setEvtDate,  ph: "Date",          type: "date" },
                  { val: evtTime,  set: setEvtTime,  ph: "Time",          type: "time" },
                  { val: evtLoc,   set: setEvtLoc,   ph: "Location",      type: "text" },
                  { val: evtDesc,  set: setEvtDesc,  ph: "Description (optional)", type: "text" },
                ] as { val: string; set: (v: string) => void; ph: string; type: string }[]).map(f => (
                  <input key={f.ph} value={f.val} type={f.type} onChange={e => f.set(e.target.value)} placeholder={f.ph}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 13, boxSizing: "border-box", marginBottom: 8, outline: "none" }} />
                ))}
                <button
                  onClick={() => {
                    if (!evtTitle.trim() || !onEventCreate) return;
                    onEventCreate({ title: evtTitle.trim(), date: evtDate, time: evtTime, location: evtLoc.trim(), description: evtDesc.trim() });
                    setEvtTitle(""); setEvtDate(""); setEvtTime(""); setEvtLoc(""); setEvtDesc(""); setAttachView("home"); setAttachOpen(false);
                  }}
                  style={{ width: "100%", padding: "11px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", cursor: "pointer", color: "#050D18", fontSize: 14, fontWeight: 700, marginTop: 2 }}
                >
                  Send Event
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Floating lock / cancel indicators — portalled to body to escape transform ancestors */}
      {typeof window !== "undefined" && recMode === "holding" && micScreenPos.current && createPortal(
        <>
          {/* Lock indicator — above mic, visible above the finger */}
          <div
            ref={lockOverlayRef}
            style={{
              position: "fixed",
              left: micScreenPos.current.cx,
              top: micScreenPos.current.cy - 110,
              transform: "translateX(-50%)",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
              pointerEvents: "none", zIndex: 99999,
              opacity: 0.6,
            }}
          >
            <div style={{ width: 38, height: 38, borderRadius: "50%", background: "rgba(212,168,32,0.18)", border: "1.5px solid rgba(212,168,32,0.55)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Lock size={18} color="#D4A820" strokeWidth={2.5} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              {[0, 1, 2].map(i => (
                <ChevronUp key={i} size={15} color="#D4A820" strokeWidth={3}
                  style={{ marginTop: -3, opacity: 1 - i * 0.28, animation: `cib-lock-arrow 0.85s ${i * 0.18}s ease-in-out infinite` }} />
              ))}
            </div>
          </div>
          {/* Cancel indicator — left of mic, visible beside the finger */}
          <div
            ref={cancelOverlayRef}
            style={{
              position: "fixed",
              left: micScreenPos.current.cx - 112,
              top: micScreenPos.current.cy,
              transform: "translateY(-50%)",
              display: "flex", alignItems: "center", gap: 3,
              pointerEvents: "none", zIndex: 99999,
              opacity: 0.6,
            }}
          >
            {[2, 1, 0].map(i => (
              <ChevronLeft key={i} size={15} color="#EF4444" strokeWidth={3}
                style={{ marginRight: -3, opacity: 1 - i * 0.28, animation: `cib-cancel-arrow 0.85s ${i * 0.18}s ease-in-out infinite` }} />
            ))}
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "rgba(239,68,68,0.18)", border: "1.5px solid rgba(239,68,68,0.55)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Trash2 size={15} color="#EF4444" strokeWidth={2} />
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
