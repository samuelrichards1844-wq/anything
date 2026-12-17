"use client";

import { ChevronLeft, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import s from "./auth.module.css";
import { body, display } from "./fonts";

export { s };

export function AuthRoot({ children }: { children: ReactNode }) {
  return <div className={`${s.root} ${display.variable} ${body.variable}`}>{children}</div>;
}

export function Screen({ children }: { children: ReactNode }) {
  return (
    <AuthRoot>
      <main className={s.screen}>{children}</main>
    </AuthRoot>
  );
}

export function Header({
  onBack,
  close,
  progress,
  right,
}: {
  onBack?: () => void;
  close?: boolean;
  progress?: number;
  right?: ReactNode;
}) {
  return (
    <header className={s.header}>
      {onBack ? (
        <button type="button" className={s.iconButton} onClick={onBack} aria-label={close ? "Close" : "Back"}>
          {close ? <X size={26} strokeWidth={2} /> : <ChevronLeft size={28} strokeWidth={2} />}
        </button>
      ) : null}
      {progress !== undefined ? (
        <div className={s.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <div className={s.progressFill} style={{ width: `${progress * 100}%` }} />
        </div>
      ) : null}
      {right ? <div className={s.headerRight}>{right}</div> : null}
    </header>
  );
}

export function ErrorNote({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className={s.error} role="alert">
      {message}
    </p>
  );
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className={s.toast} role="status">
      {message}
    </div>
  );
}

export function Logo({ size = 64, color = "#fff" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 100 62" aria-hidden="true">
      <circle cx="35" cy="31" r="24" fill="none" stroke={color} strokeWidth="8" />
      <circle cx="65" cy="31" r="24" fill="none" stroke={color} strokeOpacity="0.65" strokeWidth="8" />
    </svg>
  );
}

/** Six one-digit boxes; supports typing, backspace, paste and SMS autofill. */
export function OtpInput({
  value,
  onChange,
  invalid,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (autoFocus) refs.current[Math.min(value.length, 5)]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  function setFrom(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) return;
    const next = (value.slice(0, index) + clean).slice(0, 6);
    onChange(next);
    refs.current[Math.min(next.length, 5)]?.focus();
  }

  return (
    <div className={s.otp} role="group" aria-label="6-digit code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={s.otpBox}
          value={d}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={i === 0 ? 6 : 1}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setFrom(i, e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            setFrom(0, e.clipboardData.getData("text"));
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              const cut = d ? i : Math.max(i - 1, 0);
              onChange(value.slice(0, cut));
              refs.current[cut]?.focus();
            } else if (e.key === "ArrowLeft") refs.current[Math.max(i - 1, 0)]?.focus();
            else if (e.key === "ArrowRight") refs.current[Math.min(i + 1, 5)]?.focus();
          }}
        />
      ))}
    </div>
  );
}

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12s4.15 9.25 9.25 9.25c5.34 0 8.88-3.75 8.88-9.04 0-.61-.07-1.07-.15-1.53z" />
    </svg>
  );
}

export function AppleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M16.37 12.6c-.02-2.33 1.9-3.45 1.99-3.5-1.08-1.59-2.77-1.8-3.37-1.83-1.43-.15-2.8.85-3.53.85-.73 0-1.85-.83-3.04-.81-1.56.02-3 .91-3.81 2.31-1.62 2.82-.41 6.99 1.17 9.28.77 1.12 1.69 2.38 2.9 2.33 1.16-.05 1.6-.75 3.01-.75 1.4 0 1.8.75 3.03.73 1.25-.02 2.04-1.14 2.81-2.26.88-1.3 1.25-2.55 1.27-2.62-.03-.01-2.43-.93-2.43-3.73zM14.06 5.75c.64-.78 1.07-1.85.95-2.93-.92.04-2.04.61-2.7 1.39-.59.69-1.11 1.79-.97 2.85 1.03.08 2.08-.52 2.72-1.31z" />
    </svg>
  );
}
