"use client";

// Settings screen (45) rows added on the Celeray backend: quiet hours, who sees my birthday,
// who can message me, transaction PIN, devices and data download.
import { useEffect, useState } from "react";
import { BellOff, Cake, Download, KeyRound, MessageCircle, Smartphone } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { ListItem, Sheet } from "@/components/ui";
import PinSheet from "@/components/money/PinSheet";

type Profile = Record<string, unknown> & { id: string };
type Update = (fields: Record<string, unknown>, msg?: string) => Promise<boolean>;
type Toast = { show: (msg: string) => void };

const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "am" : "pm"}`;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

function Choice<T extends string>({ value, options, onPick }: {
  value: T; options: { value: T; label: string; sub?: string }[]; onPick: (v: T) => void;
}) {
  return (
    <div className="c-list" style={{ marginTop: 12 }}>
      {options.map(o => (
        <button key={o.value} type="button" className="c-item" onClick={() => onPick(o.value)}
          style={{ width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer" }}>
          <div className="c-grow">
            <div className="title">{o.label}</div>
            {o.sub && <div className="sub">{o.sub}</div>}
          </div>
          <span aria-hidden style={{
            width: 20, height: 20, borderRadius: 10, flexShrink: 0,
            border: `2px solid ${o.value === value ? "var(--c-green)" : "var(--c-line-strong)"}`,
            boxShadow: o.value === value ? "inset 0 0 0 4px var(--c-card), inset 0 0 0 10px var(--c-green)" : undefined,
          }} />
        </button>
      ))}
    </div>
  );
}

/** Notifications → Quiet hours. */
export function QuietHoursRow({ p, update }: { p: Profile; update: Update }) {
  const start = p.quiet_hours_start as number | null | undefined;
  const end = p.quiet_hours_end as number | null | undefined;
  const on = start != null && end != null;
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(start ?? 22);
  const [e, setE] = useState(end ?? 7);
  return (
    <>
      <ListItem onClick={() => { setS(start ?? 22); setE(end ?? 7); setOpen(true); }} chevron
        leading={<span className="c-icon-tile grey"><BellOff size={18} /></span>}
        title="Quiet hours" sub="Money and security still come through"
        meta={on ? `${hourLabel(start!)}–${hourLabel(end!)}` : "Off"} />
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="c-h2">Quiet hours</div>
        <div className="c-small" style={{ margin: "4px 0 14px" }}>
          No alerts for chats, community and celebrations in these hours. Payments, loans and security alerts still come through.
        </div>
        <div className="c-grid2">
          <div className="c-field"><label htmlFor="qs">From</label>
            <select id="qs" className="c-input" value={s} onChange={ev => setS(Number(ev.target.value))}>
              {HOURS.map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select></div>
          <div className="c-field"><label htmlFor="qe">Until</label>
            <select id="qe" className="c-input" value={e} onChange={ev => setE(Number(ev.target.value))}>
              {HOURS.map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select></div>
        </div>
        <div className="c-col" style={{ marginTop: 16 }}>
          <button type="button" className="c-btn block" disabled={s === e}
            onClick={async () => { if (await update({ quiet_hours_start: s, quiet_hours_end: e }, "Quiet hours saved")) setOpen(false); }}>
            Save
          </button>
          {on && (
            <button type="button" className="c-btn block outline"
              onClick={async () => { if (await update({ quiet_hours_start: null, quiet_hours_end: null }, "Quiet hours off")) setOpen(false); }}>
              Turn off
            </button>
          )}
        </div>
      </Sheet>
    </>
  );
}

type Visibility = "everyone" | "communities" | "only_me";
type MessageRule = "everyone" | "community" | "nobody";
const VIS: { value: Visibility; label: string; sub?: string }[] = [
  { value: "everyone", label: "Everyone on Celeray" },
  { value: "communities", label: "My community", sub: "Members of the community you belong to" },
  { value: "only_me", label: "Only me", sub: "Your community won't be reminded to celebrate you" },
];
const MSG: { value: MessageRule; label: string; sub?: string }[] = [
  { value: "everyone", label: "Anyone on Celeray" },
  { value: "community", label: "My community", sub: "People you've already chatted with can still reply" },
  { value: "nobody", label: "Nobody new", sub: "Only people you've already chatted with" },
];

/** Privacy → Who sees my birthday, Who can message me. */
export function PrivacyRows({ p, update, toast, setP }: {
  p: Profile; update: Update; toast: Toast; setP: (f: (prev: Profile | null) => Profile | null) => void;
}) {
  const [sheet, setSheet] = useState<null | "birthday" | "messages">(null);
  const vis = ((p.birthday_visibility as Visibility) || "communities");
  const rule = ((p.message_privacy as MessageRule) || "everyone");

  async function setVisibility(v: Visibility) {
    try {
      await api("/me/privacy", { method: "PUT", body: { birthday_visibility: v } });
      setP(prev => prev ? { ...prev, birthday_visibility: v } : prev);
      toast.show("Saved");
      setSheet(null);
    } catch (e) { toast.show(e instanceof ApiError ? e.message : "Couldn't save. Try again."); }
  }

  return (
    <>
      <ListItem onClick={() => setSheet("birthday")} chevron leading={<span className="c-icon-tile grey"><Cake size={18} /></span>}
        title="Who sees my birthday" meta={VIS.find(o => o.value === vis)?.label.replace(" on Celeray", "")} />
      <ListItem onClick={() => setSheet("messages")} chevron leading={<span className="c-icon-tile grey"><MessageCircle size={18} /></span>}
        title="Who can message me" meta={MSG.find(o => o.value === rule)?.label} />
      <Sheet open={sheet === "birthday"} onClose={() => setSheet(null)}>
        <div className="c-h2">Who sees my birthday</div>
        <Choice value={vis} options={VIS} onPick={setVisibility} />
      </Sheet>
      <Sheet open={sheet === "messages"} onClose={() => setSheet(null)}>
        <div className="c-h2">Who can message me</div>
        <Choice value={rule} options={MSG}
          onPick={async v => { if (await update({ message_privacy: v }, "Saved")) setSheet(null); }} />
      </Sheet>
    </>
  );
}

type Device = { id: string; user_agent: string | null; created_at: string; last_seen_at: string; current: boolean };

function deviceName(ua: string | null): string {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac"
    : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Device";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome"
    : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return browser ? `${browser} on ${os}` : os;
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return "Active now";
  if (m < 60) return `Active ${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `Active ${h}h ago`;
  return `Active ${new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
};

/** Security → Transaction PIN, Devices. */
export function SecurityRows({ toast }: { toast: Toast }) {
  const [pinOpen, setPinOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devices, setDevices] = useState<Device[] | null>(null);

  async function load() {
    try { setDevices((await api<{ sessions: Device[] }>("/me/sessions")).sessions); } catch { setDevices([]); }
  }
  useEffect(() => { void load(); }, []);

  async function revoke(id: string) {
    try {
      await api(`/me/sessions/${id}/revoke`, { body: {} });
      toast.show(id === "others" ? "Signed out of other devices" : "Device signed out");
      await load();
    } catch (e) { toast.show(e instanceof ApiError ? e.message : "Couldn't sign it out. Try again."); }
  }

  const others = (devices ?? []).filter(d => !d.current).length;
  return (
    <>
      <ListItem onClick={() => setPinOpen(true)} chevron leading={<span className="c-icon-tile grey"><KeyRound size={18} /></span>}
        title="Transaction PIN" sub="Asked when you send, withdraw or sign a loan" meta="Change" />
      <ListItem onClick={() => setDevOpen(true)} chevron leading={<span className="c-icon-tile grey"><Smartphone size={18} /></span>}
        title="Devices" meta={devices ? `${devices.length} signed in` : ""} />
      <PinSheet open={pinOpen} change title="Transaction PIN" onClose={() => setPinOpen(false)}
        onVerified={() => { setPinOpen(false); toast.show("Transaction PIN saved"); }} />
      <Sheet open={devOpen} onClose={() => setDevOpen(false)}>
        <div className="c-h2">Devices</div>
        <div className="c-small" style={{ margin: "4px 0 12px" }}>Where your account is signed in. Sign out any you don&apos;t recognise.</div>
        <div className="c-list">
          {(devices ?? []).map(d => (
            <div key={d.id} className="c-item">
              <span className="c-icon-tile grey"><Smartphone size={18} /></span>
              <div className="c-grow">
                <div className="title">{deviceName(d.user_agent)}</div>
                <div className="sub">{d.current ? "This device" : ago(d.last_seen_at)}</div>
              </div>
              {!d.current && <button type="button" className="c-btn sm outline" onClick={() => revoke(d.id)}>Sign out</button>}
            </div>
          ))}
        </div>
        {others > 0 && (
          <button type="button" className="c-btn block outline" style={{ marginTop: 14 }} onClick={() => revoke("others")}>
            Sign out of all other devices
          </button>
        )}
      </Sheet>
    </>
  );
}

/** Account → Download my data. */
export function DownloadDataRow() {
  return (
    <a href="/backend/me/export" download className="c-item" style={{ textDecoration: "none", color: "inherit" }}>
      <span className="c-icon-tile grey"><Download size={18} /></span>
      <div className="c-grow">
        <div className="title">Download my data</div>
        <div className="sub">Your profile, wallet, loans and messages as a file</div>
      </div>
    </a>
  );
}
