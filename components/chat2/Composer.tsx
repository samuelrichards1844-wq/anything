"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, CalendarDays, FileText, Image as ImageIcon, Mic, Plus, Send, Square, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/ui";

export type ComposerQuote = { label: string; text: string } | null;

type Props = {
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onVoice?: (url: string) => void;
  onMedia?: (url: string, kind: "image" | "document", name?: string) => void;
  onPoll?: (question: string, options: string[]) => void;
  onEvent?: (e: { title: string; date: string; time: string; location: string; description: string }) => void;
  onTyping?: (typing: boolean) => void;
  quote?: ComposerQuote;       // reply or edit preview
  onClearQuote?: () => void;
  disabled?: boolean;
  disabledNote?: string;
  /** Shown beside the message box, e.g. the engagement meter. */
  meter?: ReactNode;
};

/** Message bar fixed to the bottom of a chat: attach, type, record. */
export default function Composer(p: Props) {
  const [menu, setMenu] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingOn = useRef(false);

  // Voice recording
  const [rec, setRec] = useState<"idle" | "recording" | "sending">("idle");
  const [secs, setSecs] = useState(0);
  const mr = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelRef = useRef(false);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    stream.current?.getTracks().forEach(t => t.stop());
  }, []);

  function changed(v: string) {
    p.onChange(v);
    if (!p.onTyping) return;
    if (!typingOn.current) { typingOn.current = true; p.onTyping(true); }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => { typingOn.current = false; p.onTyping?.(false); }, 2000);
  }

  async function upload(file: File, kind: "image" | "document") {
    setMenu(false);
    setUploading(true);
    const sb = createClient();
    const ext = file.name.split(".").pop() ?? "bin";
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await sb.storage.from("chat-media").upload(path, file);
    if (!error) p.onMedia?.(sb.storage.from("chat-media").getPublicUrl(path).data.publicUrl, kind, file.name);
    setUploading(false);
  }

  async function startRec() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find(m => MediaRecorder.isTypeSupported?.(m)) || "";
      const r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      cancelRef.current = false;
      r.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = async () => {
        s.getTracks().forEach(t => t.stop());
        if (timer.current) clearInterval(timer.current);
        if (cancelRef.current || !chunks.current.length) { setRec("idle"); setSecs(0); return; }
        setRec("sending");
        const type = r.mimeType || "audio/webm";
        const blob = new Blob(chunks.current, { type });
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const sb = createClient();
        const path = `voice_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
        const { data, error } = await sb.storage.from("voice-notes").upload(path, blob, { contentType: type, upsert: false });
        if (!error && data) p.onVoice?.(sb.storage.from("voice-notes").getPublicUrl(data.path).data.publicUrl);
        setRec("idle"); setSecs(0);
      };
      r.start();
      mr.current = r;
      setRec("recording"); setSecs(0);
      timer.current = setInterval(() => setSecs(x => x + 1), 1000);
    } catch {
      alert("Allow microphone access to send voice notes.");
    }
  }
  function stopRec(cancel: boolean) {
    cancelRef.current = cancel;
    mr.current?.state !== "inactive" && mr.current?.stop();
  }

  const hasText = p.value.trim().length > 0;

  return (
    <>
      <div className="c-composer">
        <div style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
          {p.quote && (
            <div className="c-row" style={{ background: "#fff", borderRadius: 12, padding: "8px 12px", borderLeft: "3px solid var(--c-green)" }}>
              <div className="c-grow">
                <div className="c-tiny c-strong" style={{ color: "var(--c-green)" }}>{p.quote.label}</div>
                <div className="c-small c-ellipsis">{p.quote.text}</div>
              </div>
              <button type="button" onClick={p.onClearQuote} aria-label="Cancel"><X size={18} /></button>
            </div>
          )}
          {p.disabled ? (
            <div className="c-small" style={{ textAlign: "center", padding: "12px 0" }}>{p.disabledNote}</div>
          ) : rec !== "idle" ? (
            <div className="c-row" style={{ gap: 10 }}>
              <button type="button" className="c-icon-btn" onClick={() => stopRec(true)} aria-label="Discard voice note">
                <Trash2 size={18} color="var(--c-red)" />
              </button>
              <div className="c-grow c-row" style={{ background: "#fff", height: 44, borderRadius: 999, padding: "0 16px", gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: 4, background: "var(--c-red)" }} />
                {rec === "sending" ? "Sending voice note…" : `Recording ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}
              </div>
              <button type="button" className="c-icon-btn" style={{ background: "var(--c-green)", color: "#fff", width: 44, height: 44 }}
                onClick={() => stopRec(false)} disabled={rec === "sending"} aria-label="Send voice note">
                <Square size={16} fill="currentColor" />
              </button>
            </div>
          ) : (
            <div className="c-row" style={{ gap: 10 }}>
              <button type="button" className="c-icon-btn" onClick={() => setMenu(true)} aria-label="Attach" disabled={uploading}>
                <Plus size={22} />
              </button>
              <input
                value={p.value}
                onChange={e => changed(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (hasText) p.onSend(); } }}
                placeholder={uploading ? "Uploading…" : p.placeholder}
                aria-label="Message"
              />
              {p.meter}
              {hasText || !p.onVoice ? (
                <button type="button" className="c-icon-btn" onClick={p.onSend} disabled={!hasText}
                  style={{ background: "var(--c-green)", color: "#fff", width: 44, height: 44 }} aria-label="Send">
                  <Send size={18} />
                </button>
              ) : (
                <button type="button" className="c-icon-btn" onClick={startRec}
                  style={{ background: "var(--c-green)", color: "#fff", width: 44, height: 44 }} aria-label="Record voice note">
                  <Mic size={20} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <input ref={imgRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) upload(f, "image"); e.target.value = ""; }} />
      <input ref={docRef} type="file" hidden onChange={e => { const f = e.target.files?.[0]; if (f) upload(f, "document"); e.target.value = ""; }} />

      <Sheet open={menu} onClose={() => setMenu(false)}>
        <div className="c-h3">Share</div>
        <div className="c-list">
          {p.onMedia && <button type="button" className="c-item" onClick={() => imgRef.current?.click()}><span className="c-icon-tile"><ImageIcon size={20} /></span><span className="title">Photo</span></button>}
          {p.onMedia && <button type="button" className="c-item" onClick={() => docRef.current?.click()}><span className="c-icon-tile"><FileText size={20} /></span><span className="title">Document</span></button>}
          {p.onPoll && <button type="button" className="c-item" onClick={() => { setMenu(false); setPollOpen(true); }}><span className="c-icon-tile"><BarChart3 size={20} /></span><span className="title">Poll</span></button>}
          {p.onEvent && <button type="button" className="c-item" onClick={() => { setMenu(false); setEventOpen(true); }}><span className="c-icon-tile"><CalendarDays size={20} /></span><span className="title">Event</span></button>}
        </div>
      </Sheet>

      {p.onPoll && <PollSheet open={pollOpen} onClose={() => setPollOpen(false)} onCreate={(q, o) => { p.onPoll!(q, o); setPollOpen(false); }} />}
      {p.onEvent && <EventSheet open={eventOpen} onClose={() => setEventOpen(false)} onCreate={e => { p.onEvent!(e); setEventOpen(false); }} />}
    </>
  );
}

function PollSheet({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (q: string, o: string[]) => void }) {
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const ok = q.trim() && opts.filter(o => o.trim()).length >= 2;
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="c-h3">New poll</div>
      <div className="c-field"><label>Question</label><input className="c-input" value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. Should we start a weekly cleanup?" /></div>
      {opts.map((o, i) => (
        <div key={i} className="c-field">
          <label>Option {i + 1}</label>
          <input className="c-input" value={o} onChange={e => setOpts(x => x.map((y, j) => j === i ? e.target.value : y))} />
        </div>
      ))}
      {opts.length < 6 && <button type="button" className="c-btn link" onClick={() => setOpts(x => [...x, ""])}>+ Add an option</button>}
      <button type="button" className="c-btn block" disabled={!ok}
        onClick={() => { onCreate(q.trim(), opts.map(o => o.trim()).filter(Boolean)); setQ(""); setOpts(["", ""]); }}>
        Post poll
      </button>
    </Sheet>
  );
}

function EventSheet({ open, onClose, onCreate }: {
  open: boolean; onClose: () => void;
  onCreate: (e: { title: string; date: string; time: string; location: string; description: string }) => void;
}) {
  const [e, setE] = useState({ title: "", date: "", time: "", location: "", description: "" });
  const set = (k: keyof typeof e) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setE(x => ({ ...x, [k]: ev.target.value }));
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="c-h3">New event</div>
      <div className="c-field"><label>Title</label><input className="c-input" value={e.title} onChange={set("title")} placeholder="End-of-year meeting" /></div>
      <div className="c-grid2">
        <div className="c-field"><label>Date</label><input className="c-input" type="date" value={e.date} onChange={set("date")} /></div>
        <div className="c-field"><label>Time</label><input className="c-input" type="time" value={e.time} onChange={set("time")} /></div>
      </div>
      <div className="c-field"><label>Where</label><input className="c-input" value={e.location} onChange={set("location")} placeholder="Community hall" /></div>
      <div className="c-field"><label>Details</label><textarea className="c-input" value={e.description} onChange={set("description")} /></div>
      <button type="button" className="c-btn block" disabled={!e.title.trim() || !e.date}
        onClick={() => { onCreate(e); setE({ title: "", date: "", time: "", location: "", description: "" }); }}>
        Post event
      </button>
    </Sheet>
  );
}
