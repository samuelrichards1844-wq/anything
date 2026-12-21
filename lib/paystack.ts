"use client";

import { useEffect, useState } from "react";

// Paystack inline checkout, loaded once per page. The webhook credits the
// wallet; /api/payments/verify records the payment without waiting for it.
type PaystackSetup = {
  key: string; email: string; amount: number; currency: "NGN"; ref: string; channels?: string[];
  label?: string; metadata?: Record<string, unknown>;
  callback: (res: { reference: string }) => void; onClose: () => void;
};
type Pop = { setup(o: PaystackSetup): { openIframe(): void } };
// The legacy wallet declares window.PaystackPop as any, so read it through a cast.
const pop = (): Pop | undefined => (window as unknown as { PaystackPop?: Pop }).PaystackPop;

const SRC = "https://js.paystack.co/v1/inline.js";

export function usePaystack() {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (pop()) { setReady(true); return; }
    let poll: ReturnType<typeof setInterval> | undefined;
    const watch = () => { poll = setInterval(() => { if (pop()) { setReady(true); clearInterval(poll); } }, 150); };
    if (document.querySelector(`script[src="${SRC}"]`)) watch();
    else {
      const s = document.createElement("script");
      s.src = SRC; s.async = true; s.onload = watch; s.onerror = () => setFailed(true);
      document.head.appendChild(s);
    }
    return () => { if (poll) clearInterval(poll); };
  }, []);
  return { ready, failed };
}

/** Opens checkout; resolves with the reference, or null if closed. */
export function payWithPaystack(o: Omit<PaystackSetup, "key" | "callback" | "onClose" | "currency" | "ref"> & { refPrefix?: string }): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const key = process.env.NEXT_PUBLIC_PAYSTACK_KEY || "";
    if (!pop()) { reject(new Error("Payments are still loading. Try again in a moment.")); return; }
    if (!key) { reject(new Error("Card payments aren't set up yet.")); return; }
    const { refPrefix = "cel", ...rest } = o;
    pop()!.setup({
      ...rest, key, currency: "NGN",
      ref: `${refPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      callback: r => resolve(r.reference),
      onClose: () => resolve(null),
    }).openIframe();
  });
}
