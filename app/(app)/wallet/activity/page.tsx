"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, RefreshCw, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Chips, Empty, Skeleton, SubHeader, useToast } from "@/components/ui";
import { activityTime, naira, nairaSigned } from "@/lib/format";
import { groupByDay, timeOfDay } from "@/lib/group";
import { POINTS_ONLY, isIncoming, signedAmount, txnTitle, type Txn } from "@/lib/money/transactions";

type Filter = "all" | "in" | "out";
const PAGE = 50;

export default function ActivityPage() {
  const supabase = createClient();
  const toast = useToast();
  const [rows, setRows] = useState<Txn[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [more, setMore] = useState(false);
  const [syncing, setSyncing] = useState(false);

  async function load(offset = 0) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from("transactions").select("id,type,amount,description,direction,created_at,recipient_id,status")
      .eq("user_id", user.id).order("created_at", { ascending: false }).range(offset, offset + PAGE - 1);
    const list = ((data || []) as Txn[]).filter(t => !POINTS_ONLY.has(t.type));
    setRows(prev => offset ? [...(prev || []), ...list] : list);
    setMore((data || []).length === PAGE);
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (rows || []).filter(t =>
      (filter === "all" || (filter === "in") === isIncoming(t)) &&
      (!term || txnTitle(t).toLowerCase().includes(term) || (t.description || "").toLowerCase().includes(term)));
  }, [rows, filter, q]);

  const totals = useMemo(() => {
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    let inn = 0, out = 0;
    for (const t of rows || []) {
      if (new Date(t.created_at) < month) continue;
      const v = signedAmount(t);
      if (v > 0) inn += v; else out -= v;
    }
    return { inn, out };
  }, [rows]);

  async function sync() {
    setSyncing(true);
    const res = await fetch("/api/payments/sync-history", { method: "POST" });
    setSyncing(false);
    if (!res.ok) { toast.show("Couldn't check for missing payments."); return; }
    await load();
    toast.show("Payments are up to date");
  }

  function download() {
    const lines = [["Date", "Description", "Type", "Amount (NGN)"].join(",")];
    for (const t of shown) {
      lines.push([new Date(t.created_at).toISOString(), `"${(t.description || txnTitle(t)).replace(/"/g, "'")}"`, t.type, signedAmount(t)].join(","));
    }
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `celeray-statement-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Activity" backHref="/wallet"
        action={<button type="button" className="c-icon-btn" aria-label="Download statement" onClick={download} disabled={!rows?.length}><Download size={18} /></button>} />

      <section className="c-grid2">
        <div className="c-card tight"><div className="c-tiny">In this month</div><div className="c-h3 c-green-text">{naira(totals.inn)}</div></div>
        <div className="c-card tight"><div className="c-tiny">Out this month</div><div className="c-h3">{naira(totals.out)}</div></div>
      </section>

      <label className="c-search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search activity" /></label>
      <Chips value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "in", label: "Money in" }, { value: "out", label: "Money out" }]} />

      {rows === null ? <><Skeleton h={60} /><Skeleton h={60} /><Skeleton h={60} /></> : shown.length === 0 ? (
        <Empty title="No activity yet" body="Money you add, send, receive and contribute shows here." />
      ) : (
        groupByDay(shown, t => t.created_at).map(g => {
          const net = g.items.reduce((s, t) => s + signedAmount(t), 0);
          return (
            <div key={g.label} style={{ display: "contents" }}>
              <div className="c-group-head">
                <span className="c-section-label">{g.label}</span>
                <span className="c-tiny" style={{ fontVariantNumeric: "tabular-nums" }}>{nairaSigned(net)}</span>
              </div>
              <section className="c-list rows">
                {g.items.map(t => {
                  const v = signedAmount(t);
                  const label = g.label === "Today" || g.label === "Yesterday" ? timeOfDay(t.created_at) : activityTime(t.created_at);
                  return (
                    <div key={t.id} className="c-item">
                      <span className={`c-icon-tile${v < 0 ? " grey" : ""}`}>{v < 0 ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}</span>
                      <div className="c-grow">
                        <div className="title c-ellipsis">{txnTitle(t)}</div>
                        <div className="sub c-ellipsis">{[t.description && t.description !== txnTitle(t) ? t.description : null, label].filter(Boolean).join(" · ")}</div>
                      </div>
                      <span className="amount" style={{ color: v > 0 ? "var(--c-green)" : "var(--c-text)" }}>{nairaSigned(v)}</span>
                    </div>
                  );
                })}
              </section>
            </div>
          );
        })
      )}
      {more && <button type="button" className="c-btn block outline" onClick={() => load(rows?.length || 0)}>Load more</button>}
      <button type="button" className="c-btn block link" disabled={syncing} onClick={sync}>
        <RefreshCw size={15} /> {syncing ? "Checking…" : "Missing a payment? Check again"}
      </button>
      {toast.node}
    </main>
  );
}
