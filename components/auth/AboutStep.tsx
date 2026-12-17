"use client";

import { Check } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";
import { ErrorNote, Header, s } from "./ui";

type Visibility = "everyone" | "communities" | "only_me";
type Availability = { state: "idle" | "checking" | "ok" | "bad"; message?: string };

function latestAdultDob(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return d.toISOString().slice(0, 10);
}

function nameError(name: string): string | null {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) return null;
  if (!/^[\p{L}][\p{L}\p{M}'’.\- ]*$/u.test(n)) return "Use letters only, as on your BVN.";
  if (n.split(" ").length < 2) return "Enter your first and last name.";
  return null;
}

function usernameError(u: string): string | null {
  if (!u) return null;
  if (u.length < 3) return "Usernames are 3 to 20 characters.";
  if (!/^[a-z0-9._]+$/.test(u)) return "Use letters, numbers, dots and underscores only.";
  if (/^[._]|[._]$/.test(u) || /\.\./.test(u)) return "Can't start or end with a dot or underscore.";
  return null;
}

export function AboutStep({ me, onBack, onDone }: { me: Me | null; onBack: () => void; onDone: (me: Me) => void }) {
  const [fullName, setFullName] = useState(me?.user.full_name ?? "");
  const [dob, setDob] = useState(me?.user.date_of_birth ?? "");
  const [username, setUsername] = useState(me?.user.username ?? "");
  const [visibility, setVisibility] = useState<Visibility>(me?.user.birthday_visibility ?? "communities");
  const [avail, setAvail] = useState<Availability>({ state: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maxDob = useMemo(latestAdultDob, []);

  const localUsernameError = usernameError(username);
  useEffect(() => {
    if (!username || localUsernameError) {
      setAvail({ state: localUsernameError ? "bad" : "idle", message: localUsernameError ?? undefined });
      return;
    }
    setAvail({ state: "checking" });
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; message: string }>(`/auth/username-available?username=${encodeURIComponent(username)}`);
        setAvail({ state: r.available ? "ok" : "bad", message: r.message });
      } catch {
        setAvail({ state: "idle" });
      }
    }, 350);
    return () => clearTimeout(t);
  }, [username, localUsernameError]);

  const nErr = nameError(fullName);
  const dobErr = dob && dob > maxDob ? "You must be 18 or older to use Celeray." : null;
  const canContinue = fullName.trim() && !nErr && dob && !dobErr && avail.state === "ok" && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canContinue) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await api<Me>("/me/profile", { method: "PUT", body: { full_name: fullName, date_of_birth: dob, username, birthday_visibility: visibility } }));
    } catch (err) {
      const e = err as ApiError;
      if (e.code === "username_taken") setAvail({ state: "bad", message: e.message });
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate style={{ display: "contents" }}>
      <Header onBack={onBack} progress={0.75} right="3 of 4" />
      <h1 className={s.title}>Tell us about you</h1>
      <p className={s.lead}>Use the name on your BVN. It stays private: other people only ever see your username.</p>

      <div className={s.field}>
        <label className={s.label} htmlFor="fullName">Full name</label>
        <input id="fullName" className={s.input} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} aria-invalid={nErr ? true : undefined} maxLength={80} autoFocus />
        {nErr ? <p className={s.hintError}>{nErr}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="dob">Date of birth</label>
        <input id="dob" className={s.input} type="date" autoComplete="bday" max={maxDob} min="1906-01-01" value={dob} onChange={(e) => setDob(e.target.value)} aria-invalid={dobErr ? true : undefined} />
        {dobErr ? <p className={s.hintError}>{dobErr}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="username">Username</label>
        <div className={s.inputWrap}>
          <span className={s.inputPrefix}>@</span>
          <input
            id="username"
            className={`${s.input} ${s.inputWithPrefix} ${avail.state === "ok" ? s.ok : ""}`}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            maxLength={20}
            onChange={(e) => setUsername(e.target.value.replace(/^@/, "").toLowerCase().replace(/\s/g, ""))}
            aria-invalid={avail.state === "bad" ? true : undefined}
            aria-describedby="username-status"
          />
          {avail.state === "ok" ? <span className={s.inputSuffix}><Check size={22} strokeWidth={2.5} aria-hidden="true" /></span> : null}
        </div>
        <p id="username-status" aria-live="polite" className={avail.state === "ok" ? s.hintOk : avail.state === "bad" ? s.hintError : s.hint}>
          {avail.state === "checking" ? "Checking…" : avail.message ?? "Letters, numbers, dots and underscores."}
        </p>
      </div>

      <div className={s.field}>
        <span className={s.label} id="vis-label">Who can see your birthday?</span>
        <div className={s.segment} role="group" aria-labelledby="vis-label">
          {([["everyone", "Everyone"], ["communities", "My communities"], ["only_me", "Only me"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={visibility === v} onClick={() => setVisibility(v)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <ErrorNote message={error} />
      <div className={s.spacer} />
      <button className={s.primary} type="submit" disabled={!canContinue}>
        {busy ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}
