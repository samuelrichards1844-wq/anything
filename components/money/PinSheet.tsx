"use client";

// Transaction PIN (screens 26, 40, 41): asked before money leaves a wallet: send, withdraw, sign a loan.
// The first time, the member creates one (entered twice). pin_verify opens a 3-minute window in the
// database that the next money action uses up (backend migration 017).
import { useEffect, useState } from "react";
import { Delete, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/ui";

type Props = {
  open: boolean;
  /** e.g. "Send ₦5,000 to @tunde.b" */
  title: string;
  onClose: () => void;
  onVerified: () => void | Promise<void>;
  /** Change PIN mode (Settings): old PIN, then the new one twice. */
  change?: boolean;
};

type Step = "loading" | "enter" | "create" | "confirm" | "old";

export default function PinSheet({ open, title, onClose, onVerified, change }: Props) {
  const [step, setStep] = useState<Step>("loading");
  const [pin, setPin] = useState("");
  const [first, setFirst] = useState<string | null>(null);
  const [old, setOld] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPin(""); setFirst(null); setOld(null); setErr(""); setStep("loading");
    createClient().rpc("pin_status", {}).then(({ data }) => {
      const has = !!(data as { has_pin?: boolean } | null)?.has_pin;
      setStep(has ? (change ? "old" : "enter") : "create");
    });
  }, [open, change]);

  async function rpc(name: string, args: Record<string, unknown>) {
    const { data, error } = await createClient().rpc(name, args);
    return (data ?? { success: false, error: error?.message ?? "Something went wrong. Try again." }) as { success: boolean; error?: string };
  }

  async function submit(value: string) {
    setBusy(true); setErr("");
    try {
      if (step === "old") { setOld(value); setStep("create"); return; }
      if (step === "create") { setFirst(value); setStep("confirm"); return; }
      if (step === "confirm") {
        if (value !== first) { setErr("The PINs don't match. Start again."); setFirst(null); setStep("create"); return; }
        const r = await rpc("pin_set", { p_pin: value, p_old: old });
        if (!r.success) { setErr(r.error ?? ""); setFirst(null); setStep(old ? "old" : "create"); setOld(null); return; }
        if (change) { await onVerified(); return; }
      }
      const r = await rpc("pin_verify", { p_pin: value });
      if (!r.success) { setErr(r.error ?? ""); return; }
      await onVerified();
    } finally { setBusy(false); setPin(""); }
  }

  function press(k: string) {
    if (busy || step === "loading") return;
    if (k === "del") { setPin(p => p.slice(0, -1)); return; }
    const next = (pin + k).slice(0, 4);
    setPin(next);
    if (next.length === 4) void submit(next);
  }

  const heading = {
    loading: title,
    enter: title,
    old: "Enter your current PIN",
    create: change ? "Choose a new PIN" : "Create a transaction PIN",
    confirm: "Enter it again",
  }[step];
  const sub = step === "enter" ? "Enter your 4-digit transaction PIN"
    : step === "create" ? "You'll use it to send, withdraw and sign loans. Don't share it with anyone."
    : step === "confirm" ? "To make sure it's right" : step === "old" ? "Then choose a new one" : "";

  return (
    <Sheet open={open} onClose={() => !busy && onClose()}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 6 }}>
        <span className="c-icon-tile" style={{ width: 44, height: 44, borderRadius: 14 }}><Lock size={20} /></span>
        <div className="c-h2" style={{ marginTop: 4 }}>{heading}</div>
        {sub && <div className="c-small">{sub}</div>}
        <div style={{ display: "flex", gap: 14, margin: "18px 0 6px" }} aria-label={`${pin.length} of 4 digits entered`}>
          {[0, 1, 2, 3].map(i => (
            <span key={i} style={{
              width: 14, height: 14, borderRadius: 7,
              background: i < pin.length ? "var(--c-green)" : "transparent",
              border: `2px solid ${i < pin.length ? "var(--c-green)" : "var(--c-line-strong)"}`,
            }} />
          ))}
        </div>
        <div className="c-hint err" role="alert" style={{ minHeight: 18 }}>{err}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 6 }}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k, i) => k === "" ? <span key={i} /> : (
          <button key={i} type="button" onClick={() => press(k)} disabled={busy || step === "loading"}
            aria-label={k === "del" ? "Delete" : k}
            style={{
              height: 58, borderRadius: 16, border: "none", fontSize: 24, fontWeight: 600, cursor: "pointer",
              background: k === "del" ? "transparent" : "var(--c-field)", color: "var(--c-text)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
            {k === "del" ? <Delete size={22} /> : k}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
