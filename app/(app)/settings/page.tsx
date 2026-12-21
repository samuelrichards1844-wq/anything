"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EyeOff, KeyRound, Landmark, LogOut, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { invalidateProfileCache } from "@/lib/profile-cache";
import { ListItem, Note, Sheet, Skeleton, SubHeader, Switch, useToast } from "@/components/ui";

// Two generations of notification settings live on profiles: notif_* columns
// (read by lib/notifications/send.ts) and the notification_preferences JSON (read by
// the notifications cron). Each switch writes where its reader looks.
type ColKey = "notif_messages" | "notif_gifts" | "notif_birthdays" | "notif_system";
type PrefKey = "birthday_due" | "low_balance" | "monthly_projection" | "gift_received" | "cely_earned"
  | "role_upgrade" | "task_completed" | "mentions" | "announcements";

const DEFAULT_PREFS: Record<PrefKey, boolean> = {
  birthday_due: true, low_balance: true, monthly_projection: true, gift_received: true, cely_earned: false,
  role_upgrade: true, task_completed: false, mentions: true, announcements: true,
};

const NOTIFS: { label: string; sub: string; col?: ColKey; pref?: PrefKey }[] = [
  { label: "Messages", sub: "Personal chats and room replies", col: "notif_messages" },
  { label: "Mentions", sub: "When someone @mentions you", pref: "mentions" },
  { label: "Announcements", sub: "Posts from your community admin", pref: "announcements" },
  { label: "Birthdays", sub: "Birthdays coming up in your community", col: "notif_birthdays" },
  { label: "Contribution reminders", sub: "Before a birthday contribution is due", pref: "birthday_due" },
  { label: "Gifts", sub: "When you receive money or a gift", col: "notif_gifts" },
  { label: "Low balance", sub: "When your wallet can't cover what's due", pref: "low_balance" },
  { label: "Monthly outlook", sub: "What you'll contribute this month", pref: "monthly_projection" },
  { label: "Tier upgrades", sub: "When your borrowing tier changes", pref: "role_upgrade" },
  { label: "Points earned", sub: "Every time you earn points", pref: "cely_earned" },
  { label: "Product updates", sub: "News and tips from Celeray", col: "notif_system" },
];

type Profile = Record<string, unknown> & { id: string };

export default function SettingsPage() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const [p, setP] = useState<Profile | null>(null);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [hideBal, setHideBal] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState({ a: "", b: "", err: "", busy: false });
  const [delOpen, setDelOpen] = useState(false);
  const [del, setDel] = useState({ text: "", err: "", busy: false });

  useEffect(() => {
    setHideBal(localStorage.getItem("celeray-hide-balance") === "1");
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (!data) return;
      setP(data as Profile);
      if (data.notification_preferences) setPrefs(v => ({ ...v, ...data.notification_preferences }));
      setAmount(data.contribution_amount ? String(data.contribution_amount) : "");
      setMessage(data.default_birthday_message ?? "");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function update(fields: Record<string, unknown>, msg = "Saved") {
    if (!p) return false;
    const { error } = await supabase.from("profiles").update(fields).eq("id", p.id);
    if (error) { toast.show(error.message); return false; }
    invalidateProfileCache();
    setP(prev => prev ? { ...prev, ...fields } : prev);
    toast.show(msg);
    return true;
  }

  function colValue(c: ColKey): boolean {
    const v = p?.[c];
    return typeof v === "boolean" ? v : c !== "notif_system";
  }

  async function toggle(n: (typeof NOTIFS)[number], on: boolean) {
    if (n.col) { await update({ [n.col]: on }, "Preference saved"); return; }
    if (n.pref) {
      const next = { ...prefs, [n.pref]: on };
      setPrefs(next);
      await update({ notification_preferences: next }, "Preference saved");
    }
  }

  async function saveAmount() {
    if (!p) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) { toast.show("Enter a valid amount"); return; }
    const ok = await update({ contribution_amount: value }, "Contribution amount saved");
    if (!ok) return;
    // Future pending contributions follow the new amount.
    await supabase.from("scheduled_contributions").update({ amount: value })
      .eq("contributor_id", p.id).eq("status", "pending")
      .gte("due_date", new Date().toISOString().split("T")[0]);
  }

  async function changePassword() {
    if (pw.a.length < 8) { setPw(v => ({ ...v, err: "Use at least 8 characters." })); return; }
    if (pw.a !== pw.b) { setPw(v => ({ ...v, err: "The passwords don't match." })); return; }
    setPw(v => ({ ...v, busy: true, err: "" }));
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    if (error) { setPw(v => ({ ...v, busy: false, err: error.message })); return; }
    setPw({ a: "", b: "", err: "", busy: false });
    setPwOpen(false);
    toast.show("Password updated");
  }

  async function logout() {
    await supabase.auth.signOut();
    invalidateProfileCache();
    router.replace("/login");
  }

  async function deleteAccount() {
    if (del.text !== "DELETE MY ACCOUNT") return;
    setDel(v => ({ ...v, busy: true, err: "" }));
    try {
      const res = await fetch("/api/account/delete", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: del.text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setDel(v => ({ ...v, busy: false, err: data.error || "Could not delete your account." })); return; }
      await supabase.auth.signOut();
      router.replace("/");
    } catch {
      setDel(v => ({ ...v, busy: false, err: "Something went wrong. Please try again." }));
    }
  }

  if (!p) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Settings" backHref="/profile" />
        <Skeleton h={200} /><Skeleton h={200} />
      </main>
    );
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Settings" backHref="/profile" />

      <div className="c-section-label">Account</div>
      <section className="c-list">
        <ListItem href="/profile/edit" chevron leading={<span className="c-icon-tile"><UserRound size={18} /></span>}
          title="Personal details" sub="Name, username, birthday, address" />
        <ListItem href="/profile/verification" chevron leading={<span className="c-icon-tile"><ShieldCheck size={18} /></span>}
          title="Verification" sub={p.is_verified ? "Identity verified" : "Not verified yet"} />
        <ListItem href="/wallet/withdraw" chevron leading={<span className="c-icon-tile"><Landmark size={18} /></span>}
          title="Bank accounts" sub="Where withdrawals and payouts go" />
      </section>

      <div className="c-section-label">Notifications</div>
      <section className="c-list">
        {NOTIFS.map(n => {
          const on = n.col ? colValue(n.col) : prefs[n.pref!];
          return (
            <div key={n.label} className="c-item">
              <div className="c-grow">
                <div className="title">{n.label}</div>
                <div className="sub">{n.sub}</div>
              </div>
              <Switch checked={on} label={n.label} onChange={v => toggle(n, v)} />
            </div>
          );
        })}
      </section>

      <div className="c-section-label">Birthday automation</div>
      <section className="c-list">
        <div className="c-item">
          <div className="c-grow">
            <div className="title">Auto-contribute</div>
            <div className="sub">Pay your community&apos;s birthday contributions on the day</div>
          </div>
          <Switch checked={!!p.automate_contributions} label="Auto-contribute"
            onChange={v => update({ automate_contributions: v }, "Preference saved")} />
        </div>
        <div className="c-item" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
          <div className="title">Amount per birthday</div>
          <div className="c-row" style={{ gap: 8 }}>
            <div className="c-input-wrap c-grow"><span className="prefix">₦</span>
              <input className="c-input" style={{ paddingLeft: 30 }} inputMode="numeric" value={amount}
                onChange={e => setAmount(e.target.value.replace(/[^\d]/g, ""))} placeholder="Community default" /></div>
            <button type="button" className="c-btn sm" style={{ height: 48 }} onClick={saveAmount}>Save</button>
          </div>
        </div>
        <div className="c-item">
          <div className="c-grow">
            <div className="title">Auto-send wishes</div>
            <div className="sub">Post your default wish on each member&apos;s birthday</div>
          </div>
          <Switch checked={!!p.automate_wishes} label="Auto-send wishes"
            onChange={v => update({ automate_wishes: v }, "Preference saved")} />
        </div>
        <div className="c-item" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
          <div className="title">Default wish</div>
          <textarea className="c-input" value={message} maxLength={280} onChange={e => setMessage(e.target.value)}
            placeholder="Happy birthday! Wishing you a wonderful year ahead." />
          <button type="button" className="c-btn sm" style={{ alignSelf: "flex-end" }}
            onClick={() => update({ default_birthday_message: message }, "Wish saved")}>Save wish</button>
        </div>
      </section>

      <div className="c-section-label">Privacy and security</div>
      <section className="c-list">
        <div className="c-item">
          <span className="c-icon-tile grey"><EyeOff size={18} /></span>
          <div className="c-grow">
            <div className="title">Hide balances</div>
            <div className="sub">Mask amounts on Home and Wallet on this device</div>
          </div>
          <Switch checked={hideBal} label="Hide balances" onChange={v => {
            setHideBal(v); localStorage.setItem("celeray-hide-balance", v ? "1" : "0"); toast.show("Preference saved");
          }} />
        </div>
        <ListItem onClick={() => setPwOpen(true)} chevron leading={<span className="c-icon-tile grey"><KeyRound size={18} /></span>}
          title="Change password" sub="Use at least 8 characters" />
        <ListItem href="/privacy" chevron title="Privacy policy" />
        <ListItem href="/terms" chevron title="Terms of service" />
      </section>

      <button type="button" className="c-btn block outline" onClick={logout}>
        <LogOut size={18} /> Log out
      </button>
      <button type="button" className="c-btn block link" style={{ color: "var(--c-red)" }} onClick={() => setDelOpen(true)}>
        <Trash2 size={16} /> Delete account
      </button>
      <div className="c-tiny" style={{ textAlign: "center" }}>Celeray 2.0 · <Link href="/dashboard/guide">Help</Link></div>

      <Sheet open={pwOpen} onClose={() => !pw.busy && setPwOpen(false)}>
        <div className="c-h2" style={{ marginBottom: 14 }}>Change password</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="c-field"><label htmlFor="p1">New password</label>
            <input id="p1" className="c-input" type="password" autoComplete="new-password" value={pw.a}
              onChange={e => setPw(v => ({ ...v, a: e.target.value }))} /></div>
          <div className="c-field"><label htmlFor="p2">Confirm password</label>
            <input id="p2" className="c-input" type="password" autoComplete="new-password" value={pw.b}
              onChange={e => setPw(v => ({ ...v, b: e.target.value }))} /></div>
          {pw.err && <div className="c-hint err" role="alert">{pw.err}</div>}
          <button type="button" className="c-btn block" disabled={pw.busy} onClick={changePassword}>
            {pw.busy ? "Updating…" : "Update password"}
          </button>
        </div>
      </Sheet>

      <Sheet open={delOpen} onClose={() => !del.busy && setDelOpen(false)}>
        <div className="c-h2">Delete your account?</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 10 }}>
          <Note icon={<Trash2 size={16} />}>
            This removes your profile, messages and history for good. Withdraw your wallet balance first: money left in it can&apos;t be recovered.
          </Note>
          <div className="c-field"><label htmlFor="dc">Type DELETE MY ACCOUNT to confirm</label>
            <input id="dc" className="c-input" value={del.text} autoCapitalize="characters"
              onChange={e => setDel(v => ({ ...v, text: e.target.value }))} /></div>
          {del.err && <div className="c-hint err" role="alert">{del.err}</div>}
          <button type="button" className="c-btn block danger" disabled={del.busy || del.text !== "DELETE MY ACCOUNT"}
            onClick={deleteAccount}>{del.busy ? "Deleting…" : "Delete my account"}</button>
        </div>
      </Sheet>
      {toast.node}
    </main>
  );
}
