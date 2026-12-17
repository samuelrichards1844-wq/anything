"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";
import { ErrorNote, Header, s, Toast } from "./ui";

type Community = { id: string; name: string; type: string; join_mode: "open" | "invite" | "approval"; member_count: number };

const TYPE_LABEL: Record<string, string> = {
  street: "Street", church: "Church", school: "School", workplace: "Workplace", family: "Family", association: "Association",
};
const initials = (name: string) =>
  name.replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

export function CommunityStep({ me, onBack, onDone }: { me: Me | null; onBack: () => void; onDone: (me: Me) => void }) {
  const [code, setCode] = useState("");
  const [list, setList] = useState<Community[] | null>(null);
  const [current, setCurrent] = useState<Me | null>(me);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    api<{ communities: Community[] }>("/communities/suggested")
      .then((r) => setList(r.communities))
      .catch(() => setList([]));
  }, []);

  const joinedId = current?.community?.id ?? null;

  async function join(body: { invite_code?: string; community_id?: string }, key: string) {
    setBusy(key);
    setError(null);
    try {
      const next = await api<Me>("/me/community", { body });
      setCurrent(next);
      setCode("");
      setToast(next.community?.status === "pending" ? `Request sent to ${next.community.name}` : `You joined ${next.community?.name}`);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  async function finish() {
    setBusy("finish");
    try {
      onDone(current?.community ? current : await api<Me>("/me/community/skip", { body: {} }));
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(null);
    }
  }

  return (
    <>
      <Header
        onBack={onBack}
        progress={1}
        right={
          <button type="button" className={s.textButton} onClick={finish} disabled={busy !== null}>
            Skip
          </button>
        }
      />
      <h1 className={s.title}>Join your community</h1>
      <p className={s.lead}>You belong to one community at a time. Got an invite code from your street, church, school or workplace? Enter it here.</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim() && !joinedId) void join({ invite_code: code.trim() }, "code");
        }}
      >
        <label className={s.label} htmlFor="invite">Invite code</label>
        <div className={s.inviteRow}>
          <input
            id="invite"
            className={s.input}
            placeholder="E.G. ALLEN-248"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            value={code}
            maxLength={24}
            disabled={!!joinedId}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError(null);
            }}
          />
          <button className={s.dark} type="submit" disabled={!code.trim() || !!joinedId || busy !== null}>
            {busy === "code" ? "…" : "Join"}
          </button>
        </div>
      </form>
      <div style={{ height: 12 }} />
      <ErrorNote message={error} />

      <h2 className={s.sectionTitle} style={{ marginTop: 14 }}>Suggested for you</h2>
      <div className={s.stack}>
        {list === null ? <p className={s.hint}>Loading…</p> : null}
        {list?.map((c) => {
          const mine = joinedId === c.id;
          const label = mine
            ? current?.community?.status === "pending" ? "Requested" : "Joined"
            : c.join_mode === "open" ? "Join" : "Request";
          return (
            <div key={c.id} className={s.communityRow}>
              <div className={s.avatar} aria-hidden="true">{initials(c.name)}</div>
              <div className={s.rowText}>
                <p className={s.rowTitle}>{c.name}</p>
                <p className={s.rowSub}>
                  {TYPE_LABEL[c.type] ?? c.type} · {c.member_count.toLocaleString("en-NG")} members · {c.join_mode}
                </p>
              </div>
              <button
                type="button"
                className={s.outline}
                disabled={!!joinedId || busy !== null || c.join_mode === "invite"}
                onClick={() => join({ community_id: c.id }, c.id)}
                aria-label={`${label}: ${c.name}`}
              >
                {busy === c.id ? "…" : label}
              </button>
            </div>
          );
        })}
      </div>

      <button type="button" className={s.addLink} onClick={() => setToast("Creating a community is coming soon.")}>
        <Plus size={20} aria-hidden="true" style={{ marginTop: 2 }} /> Create a community instead (reviewed by our team)
      </button>

      <div className={s.spacer} />
      <button className={s.primary} type="button" onClick={finish} disabled={busy !== null}>
        {busy === "finish" ? "Saving…" : "Finish"}
      </button>
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
