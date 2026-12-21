"use client";

// Celeray 2.0 building blocks. Every 2.0 screen composes these so
// the whole app looks and behaves the same way.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { initials, nairaParts } from "@/lib/format";

type Tone = "green" | "warm" | "dark";

/* ── Avatar ─────────────────────────────────────────────────────── */
export function Avatar({
  name, src, size, tone = "green", square, tag,
}: {
  name?: string | null; src?: string | null; size?: "sm" | "lg" | "xl";
  tone?: Tone; square?: boolean; tag?: string;
}) {
  const cls = ["c-avatar", size, tone === "warm" && "warm", tone === "dark" && "dark", square && "square"]
    .filter(Boolean).join(" ");
  return (
    <span className={cls}>
      {src ? <img src={src} alt="" /> : initials(name)}
      {tag && <span className="c-avatar-tag">{tag}</span>}
    </span>
  );
}

/** Picks a stable avatar tone from an id, so the same person keeps the same colour. */
export function toneFor(id?: string | null): Tone {
  if (!id) return "green";
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 3 === 1 ? "warm" : "green";
}

/* ── Money ──────────────────────────────────────────────────────── */
export function Money({ amount, size = 40, kobo = false, hidden = false }: {
  amount: number; size?: number; kobo?: boolean; hidden?: boolean;
}) {
  const p = nairaParts(amount);
  return (
    <span className="c-money" style={{ fontSize: size }}>
      {hidden ? "\u20A6\u2022\u2022\u2022\u2022\u2022\u2022" : p.whole}
      {kobo && !hidden && <span className="kobo">{p.kobo}</span>}
    </span>
  );
}

/* ── Headers ────────────────────────────────────────────────────── */
export function BackButton({ href }: { href?: string }) {
  const router = useRouter();
  if (href) {
    return <Link href={href} className="c-icon-btn plain" aria-label="Back"><ChevronLeft size={28} /></Link>;
  }
  return (
    <button className="c-icon-btn plain" aria-label="Back" onClick={() => router.back()}>
      <ChevronLeft size={28} />
    </button>
  );
}

/** Title row for inner screens: back arrow, title, optional subtitle and action. */
export function SubHeader({ title, subtitle, action, back, backHref }: {
  title: ReactNode; subtitle?: ReactNode; action?: ReactNode; back?: boolean; backHref?: string;
}) {
  return (
    <header className="c-subheader">
      {(back ?? true) && <BackButton href={backHref} />}
      <div className="titles">
        <h1 className="c-h2">{title}</h1>
        {subtitle && <div className="c-small">{subtitle}</div>}
      </div>
      {action}
    </header>
  );
}

/** Big title for the four tab screens: "Market", "Wallet". */
export function TabTitle({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header className="c-topbar">
      <h1 className="c-h1">{title}</h1>
      {actions && <div className="c-row" style={{ gap: 10 }}>{actions}</div>}
    </header>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  if (!action) return <div className="c-section-label">{children}</div>;
  return (
    <div className="c-spread" style={{ margin: "8px 4px -4px" }}>
      <span className="c-section-label" style={{ margin: 0 }}>{children}</span>
      {action}
    </div>
  );
}

/* ── Controls ───────────────────────────────────────────────────── */
export function Segmented<T extends string>({ value, options, onChange, style }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; style?: CSSProperties;
}) {
  return (
    <div className="c-seg" role="group" style={style}>
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange, scroll, variant }: {
  value: T | null; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void;
  scroll?: boolean; variant?: "green";
}) {
  return (
    <div className={`c-chips${scroll ? " scroll" : ""}`}>
      {options.map(o => (
        <button key={o.value} type="button" className={`c-chip${variant ? " " + variant : ""}`}
          aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, disabled, label }: {
  checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label?: string;
}) {
  return (
    <label className="c-switch" aria-label={label}>
      <input type="checkbox" checked={checked} disabled={disabled}
        onChange={e => onChange?.(e.target.checked)} />
      <span />
    </label>
  );
}

export function ProgressBar({ pct, tone, onDark }: { pct: number; tone?: "orange"; onDark?: boolean }) {
  const w = Math.max(0, Math.min(100, pct));
  return (
    <div className={`c-bar${onDark ? " on-dark" : ""}${tone ? " " + tone : ""}`}>
      <span style={{ width: `${w}%` }} />
    </div>
  );
}

/** Account-health ring, as on the loan request and profile screens. */
export function HealthRing({ value, size = 120, stroke = 12 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="c-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E6E7E2" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c-green)" strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} />
      </svg>
      <span className="val" style={{ fontSize: size * 0.32 }}>{Math.round(v)}</span>
    </div>
  );
}

/* ── Lists ──────────────────────────────────────────────────────── */
export function ListItem({ href, onClick, leading, title, sub, meta, chevron, style }: {
  href?: string; onClick?: () => void; leading?: ReactNode; title: ReactNode; sub?: ReactNode;
  meta?: ReactNode; chevron?: boolean; style?: CSSProperties;
}) {
  const body = (
    <>
      {leading}
      <div className="c-grow">
        <div className="title c-ellipsis">{title}</div>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {meta && <div className="meta">{meta}</div>}
      {chevron && <ChevronRight size={20} color="var(--c-text-3)" />}
    </>
  );
  if (href) return <Link href={href} className="c-item" style={style}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className="c-item" style={style}>{body}</button>;
  return <div className="c-item" style={style}>{body}</div>;
}

export function KV({ k, v }: { k: ReactNode; v: ReactNode }) {
  return <div className="c-kv"><dt>{k}</dt><dd>{v}</dd></div>;
}

/* ── States ─────────────────────────────────────────────────────── */
export function Empty({ icon, title, body, action }: {
  icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode;
}) {
  return (
    <div className="c-empty">
      {icon && <div className="c-icon-tile">{icon}</div>}
      <div className="c-h3" style={{ color: "var(--c-text)" }}>{title}</div>
      {body && <div className="c-small" style={{ maxWidth: 320 }}>{body}</div>}
      {action}
    </div>
  );
}

export function Skeleton({ h = 80, r }: { h?: number; r?: number }) {
  return <div className="c-skel" style={{ height: h, borderRadius: r }} />;
}

export function Note({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <div className="c-note">{icon}<div>{children}</div></div>;
}

/* ── Sheet & toast ──────────────────────────────────────────────── */
export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="c-scrim" onClick={onClose}>
      <div className="c-sheet" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <div className="c-sheet-grip" />
        {children}
      </div>
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  const node = msg ? <div className="c-toast" role="status">{msg}</div> : null;
  return { show: setMsg, node };
}

/** Fixed bar at the bottom of detail screens (Approve, Send request, Post wish). */
export function BottomBar({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="c-bottom-bar">
      <div>
        {note && <div className="c-small" style={{ alignSelf: "flex-start" }}>{note}</div>}
        <div className="buttons">{children}</div>
      </div>
    </div>
  );
}
