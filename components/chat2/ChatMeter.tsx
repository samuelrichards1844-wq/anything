"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const FULL = 4;
type Server = { value: number; capped: boolean; awarded?: boolean };

/**
 * The engagement meter beside the message box. It fills as you chat; when it is full
 * the server checks your messages and adds +4 to your engagement score.
 */
export function useChatMeter() {
  const [value, setValue] = useState(0);
  const [capped, setCapped] = useState(false);
  const [flash, setFlash] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    fetch("/api/engagement/chat-flush").then(r => r.ok ? r.json() : null).then((m: Server | null) => {
      if (live && m) { setValue(m.value); setCapped(m.capped); }
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  const flush = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const m: Server | null = await fetch("/api/engagement/chat-flush", { method: "POST" }).then(r => r.ok ? r.json() : null).catch(() => null);
    busy.current = false;
    if (!m) return;
    if (m.awarded) { setFlash(true); setTimeout(() => setFlash(false), 1800); }
    setValue(m.value); setCapped(m.capped);
  }, []);

  /** Call after a message is sent: 0.04 for a room, 0.05 for a direct message. */
  const bump = useCallback((step: number) => {
    setValue(v => {
      const next = Math.min(FULL, +(v + step).toFixed(2));
      if (next >= FULL && v < FULL) setTimeout(flush, 400);
      return next;
    });
  }, [flush]);

  const node = <ChatMeterRing value={value} capped={capped} flash={flash} />;
  return { node, bump };
}

function ChatMeterRing({ value, capped, flash }: { value: number; capped: boolean; flash: boolean }) {
  const r = 17, c = 2 * Math.PI * r;
  const pct = flash ? 1 : Math.min(value / FULL, 1);
  const label = flash ? "Chat reward: plus 4 engagement"
    : capped ? "Chat rewards are done for today" : `Chat meter ${value.toFixed(1)} of 4`;
  return (
    <div className={`c-meter${flash ? " flash" : ""}${capped && !flash ? " capped" : ""}`} role="img" aria-label={label} title={label}>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} className="track" />
        <circle cx="20" cy="20" r={r} className="fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <span>{flash ? "+4" : capped ? "✓" : value.toFixed(1)}</span>
    </div>
  );
}
