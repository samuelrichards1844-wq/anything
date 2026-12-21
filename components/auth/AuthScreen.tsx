"use client";

import type { ReactNode } from "react";
import { BackButton } from "@/components/ui";

/** Frame for sign-in screens: back arrow, big title, subtitle, body, footer. */
export default function AuthScreen({ title, subtitle, children, footer, backHref }: {
  title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; backHref?: string;
}) {
  return (
    <div className="c-app">
      <main style={{
        minHeight: "100dvh", maxWidth: 440, margin: "0 auto", padding: "12px 20px 28px",
        display: "flex", flexDirection: "column",
      }}>
        <div style={{ marginLeft: -8 }}><BackButton href={backHref} /></div>
        <h1 className="c-h1" style={{ fontSize: 28, marginTop: 14 }}>{title}</h1>
        {subtitle && <p className="c-small" style={{ fontSize: 15, margin: "6px 0 0" }}>{subtitle}</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 24 }}>{children}</div>
        <div style={{ flex: 1, minHeight: 24 }} />
        {footer && <div className="c-small" style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 10 }}>{footer}</div>}
      </main>
    </div>
  );
}

export function PasswordInput({ id, value, onChange, show, onToggle, autoComplete, onEnter }: {
  id: string; value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void;
  autoComplete: string; onEnter?: () => void;
}) {
  return (
    <div className="c-input-wrap">
      <input id={id} className="c-input" type={show ? "text" : "password"} value={value} autoComplete={autoComplete}
        onChange={e => onChange(e.target.value)} style={{ paddingRight: 64 }}
        onKeyDown={e => { if (e.key === "Enter") onEnter?.(); }} />
      <button type="button" onClick={onToggle} className="c-btn link"
        style={{ position: "absolute", right: 14, fontSize: 13 }}>{show ? "Hide" : "Show"}</button>
    </div>
  );
}
