"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMoney } from "@/components/money/useMoney";

/** mm:ss until a deadline; refreshes the screen when it runs out. */
export function Countdown({ until, className, suffix = "" }: { until: string; className?: string; suffix?: string }) {
  const router = useRouter();
  const end = new Date(until).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((end - now) / 1000));
  useEffect(() => { if (left === 0) router.refresh(); }, [left, router]);
  const m = Math.floor(left / 60), s = left % 60;
  return <span className={className}>{left === 0 ? "Time's up" : `${m}:${String(s).padStart(2, "0")}${suffix}`}</span>;
}

export function AdActions({ id, status }: { id: string; status: "active" | "paused" | "ended" }) {
  const { run, busy, toast } = useMoney();
  const [sure, setSure] = useState(false);
  return (
    <div className="c-row" style={{ gap: 8, marginTop: 12 }}>
      <button type="button" className="c-btn sm outline" disabled={busy !== null}
        onClick={() => run("loan_offer_set_status", { p_offer_id: id, p_status: status === "paused" ? "active" : "paused" },
          { success: status === "paused" ? "Ad is live again" : "Ad paused. Borrowers can't see it." })}>
        {status === "paused" ? "Resume" : "Pause"}
      </button>
      <button type="button" className="c-btn sm danger" disabled={busy !== null}
        onClick={() => sure ? run("loan_offer_set_status", { p_offer_id: id, p_status: "ended" }, { success: "Ad ended. Unused money is back in your wallet." }) : setSure(true)}>
        {sure ? "Tap again to end" : "End ad"}
      </button>
      {toast}
    </div>
  );
}
