"use client";

// Personal account number (screens 4 and 39). Transfers into it land in Available.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useToast } from "@/components/ui";

type Acct =
  | { status: "active"; account_number: string; account_name: string; bank_name: string | null }
  | { status: "none" | "pending" | "failed" | "needs_verification" | "unavailable" | "loading"; error?: string };

const spaced = (n: string) => n.replace(/^(\d{3})(\d{3})(\d+)$/, "$1 $2 $3");

export function useAccountNumber() {
  const [acct, setAcct] = useState<Acct>({ status: "loading" });
  useEffect(() => {
    fetch("/api/wallet/account").then(r => r.json()).then(setAcct).catch(() => setAcct({ status: "failed" }));
  }, []);
  return acct;
}

async function copy(text: string, show: (m: string) => void) {
  try { await navigator.clipboard.writeText(text); show("Account number copied"); }
  catch { show(text); }
}

/** The wallet's compact card. Shows nothing until there's a number to show. */
export function AccountNumberCard() {
  const acct = useAccountNumber();
  const toast = useToast();
  if (acct.status !== "active") return null;
  return (
    <section className="c-card c-spread">
      <div>
        <div className="c-label">Your account number · {acct.bank_name || "Bank"}</div>
        <div className="c-money" style={{ fontSize: 22, margin: "6px 0 4px" }}>{spaced(acct.account_number)}</div>
        <div className="c-small">Transfers here land in Available</div>
      </div>
      <button type="button" className="c-btn outline sm" onClick={() => copy(acct.account_number, toast.show)}>Copy</button>
      {toast.node}
    </section>
  );
}

/** Add money → Bank transfer: the number in full, with copy and share. */
export function BankTransferPanel({ onCheck }: { onCheck?: () => Promise<number> }) {
  const acct = useAccountNumber();
  const toast = useToast();
  const [checking, setChecking] = useState(false);

  if (acct.status === "loading") return <section className="c-card"><div className="c-small">Getting your account number…</div></section>;
  if (acct.status === "needs_verification") return (
    <section className="c-card">
      <div className="c-strong">Verify to get your account number</div>
      <div className="c-small" style={{ margin: "4px 0 12px" }}>Once you&apos;re Level 1 you get a personal account number. Money sent to it lands in your wallet.</div>
      <Link href="/profile/verification" className="c-btn">Verify now</Link>
    </section>
  );
  if (acct.status !== "active") return (
    <section className="c-card">
      <div className="c-strong">Your account number isn&apos;t ready</div>
      <div className="c-small" style={{ marginTop: 4 }}>
        {acct.status === "unavailable" ? "Bank transfers are being switched on. Use a card for now." : "We couldn't set it up just now. Try again in a little while, or use a card."}
      </div>
    </section>
  );

  const details = `Bank: ${acct.bank_name || ""}\nAccount number: ${acct.account_number}\nAccount name: ${acct.account_name}`;
  async function share() {
    if (acct.status !== "active") return;
    if (navigator.share) { try { await navigator.share({ title: "My account details", text: details }); return; } catch { return; } }
    try { await navigator.clipboard.writeText(details); toast.show("Account details copied"); } catch { toast.show(details); }
  }

  return (
    <section className="c-card">
      <div className="c-small" style={{ fontSize: 15, lineHeight: 1.5, marginBottom: 14 }}>
        Send money from any bank app to your personal account number. It lands in Available within minutes.
      </div>
      <div style={{ background: "var(--c-bg)", borderRadius: 16, padding: 16 }}>
        <div className="c-small">Account number</div>
        <div className="c-spread" style={{ margin: "4px 0 12px" }}>
          <div className="c-money" style={{ fontSize: 28 }}>{spaced(acct.account_number)}</div>
          <button type="button" className="c-btn sm" onClick={() => copy(acct.account_number, toast.show)}>Copy</button>
        </div>
        <div className="c-row c-small" style={{ gap: 12 }}><span style={{ width: 96 }}>Bank</span><b style={{ color: "var(--c-text)" }}>{acct.bank_name}</b></div>
        <div className="c-row c-small" style={{ gap: 12, marginTop: 4 }}><span style={{ width: 96 }}>Account name</span><b style={{ color: "var(--c-text)" }}>{acct.account_name}</b></div>
      </div>
      <button type="button" className="c-btn block outline" style={{ marginTop: 14 }} onClick={share}>Share account details</button>
      {onCheck && (
        <button type="button" className="c-btn block link" style={{ marginTop: 6 }} disabled={checking} onClick={async () => {
          setChecking(true);
          const n = await onCheck().catch(() => 0);
          setChecking(false);
          toast.show(n > 0 ? "Transfer received" : "Nothing new yet. Transfers can take a few minutes.");
        }}>{checking ? "Checking…" : "I've sent it"}</button>
      )}
      {toast.node}
    </section>
  );
}
