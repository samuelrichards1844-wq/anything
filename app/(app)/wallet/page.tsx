import Link from "next/link";
import { FileText, ShieldCheck } from "lucide-react";
import { getMe } from "@/lib/data/me";
import BalanceCard from "@/components/money/BalanceCard";
import { AccountNumberCard } from "@/components/money/AccountNumber";
import { Empty, ListItem } from "@/components/ui";
import { activityTime, naira, nairaSigned } from "@/lib/format";
import { POINTS_ONLY, signedAmount, txnTitle, type Txn } from "@/lib/money/transactions";

export default async function WalletPage() {
  const { supabase, me } = await getMe();
  if (!me) return null;

  const [txRes, bankRes] = await Promise.all([
    supabase.from("transactions").select("id,type,amount,description,direction,created_at,recipient_id")
      .eq("user_id", me.id).order("created_at", { ascending: false }).limit(12),
    supabase.from("saved_bank_accounts").select("*").eq("user_id", me.id).limit(1),
  ]);

  const txns = ((txRes.data || []) as Txn[]).filter(t => !POINTS_ONLY.has(t.type)).slice(0, 5);
  const bank = (bankRes.data || [])[0] as { bank_name?: string; account_number?: string } | undefined;

  // Money held for birthday payouts the member has not unlocked yet.
  const { data: pending } = await supabase.from("birthday_progress")
    .select("collected_amount,voluntary_gifts,is_active")
    .eq("user_id", me.id).eq("is_active", true)
    .order("birthday_year", { ascending: false }).limit(1).maybeSingle();
  const birthdayHeld = pending
    ? Number(pending.collected_amount || 0) + Number(pending.voluntary_gifts || 0)
    : 0;

  const available = me.wallet_balance;
  const pots = [
    { color: "var(--c-green)", title: "Available", sub: "Ready to spend, send or withdraw", amount: available },
    ...(birthdayHeld > 0
      ? [{ color: "var(--c-orange)", title: "Birthday payout", sub: "Released to you on your birthday", amount: birthdayHeld }]
      : []),
  ];
  const total = pots.reduce((s, p) => s + p.amount, 0);
  const level = me.is_verified ? 1 : 0;

  return (
    <main className="c-screen">
      <header className="c-topbar">
        <h1 className="c-h1">Wallet</h1>
        <Link href="/wallet/statement" className="c-icon-btn" aria-label="Statements"><FileText size={19} /></Link>
      </header>

      <BalanceCard
        amount={total}
        variant="dark"
        actions={<>
          <Link href="/wallet/add" className="c-btn" style={{ flex: 1, padding: 0 }}>Add money</Link>
          <Link href="/wallet/withdraw" className="c-btn ghost-dark" style={{ flex: 1, padding: 0 }}>Withdraw</Link>
          <Link href="/wallet/send" className="c-btn ghost-dark" style={{ flex: 1, padding: 0 }}>Send</Link>
        </>}
      />

      <section className="c-list">
        {pots.map(p => (
          <div key={p.title} className="c-item" style={{ alignItems: "flex-start" }}>
            <span style={{ width: 12, height: 12, borderRadius: 6, background: p.color, marginTop: 6, flexShrink: 0 }} />
            <div className="c-grow">
              <div className="title">{p.title}</div>
              <div className="sub">{p.sub}</div>
            </div>
            <div className="c-money" style={{ fontSize: 15 }}>{naira(p.amount)}</div>
          </div>
        ))}
      </section>

      <AccountNumberCard />

      {bank?.account_number && (
        <section className="c-card c-spread">
          <div>
            <div className="c-label">Withdrawals go to · {bank.bank_name || "your bank"}</div>
            <div className="c-money" style={{ fontSize: 20, margin: "6px 0 4px" }}>
              {"\u2022\u2022\u2022\u2022 "}{bank.account_number.slice(-4)}
            </div>
            <div className="c-small">Your saved account</div>
          </div>
          <Link href="/settings/banks" className="c-btn outline sm">Change</Link>
        </section>
      )}

      <section className="c-card mint c-row" style={{ alignItems: "flex-start" }}>
        <span className="c-avatar" style={{ background: "var(--c-green)", color: "#fff" }}><ShieldCheck size={20} /></span>
        <div className="c-grow">
          <div className="c-strong" style={{ fontSize: 14.5 }}>Level {level} · {level ? "Verified" : "Member"}</div>
          <div className="c-small" style={{ color: "var(--c-ink-soft)" }}>
            {level
              ? "Add your NIN and address to reach Level 2 and borrow more."
              : "Add your BVN and a selfie to reach Level 1 and unlock your wallet, ajo and small loans."}
          </div>
        </div>
        <Link href="/profile/verification" className="c-btn sm">Upgrade</Link>
      </section>

      <section className="c-card" style={{ paddingBottom: 6 }}>
        <div className="c-spread" style={{ marginBottom: 4 }}>
          <h2 className="c-h3">Recent activity</h2>
          <Link href="/wallet/activity" className="c-green-text">See all</Link>
        </div>
        {txns.length === 0 ? (
          <Empty title="No activity yet" body="Money you add, send, receive or contribute shows here." />
        ) : (
          <div className="c-list" style={{ borderRadius: 0 }}>
            {txns.map(t => {
              const v = signedAmount(t);
              return (
                <ListItem key={t.id} style={{ padding: "14px 0" }}
                  title={txnTitle(t)} sub={activityTime(t.created_at)}
                  meta={<span className="c-money" style={{ fontSize: 15, color: v > 0 ? "var(--c-green)" : "var(--c-text)" }}>{nairaSigned(v)}</span>}
                />
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
