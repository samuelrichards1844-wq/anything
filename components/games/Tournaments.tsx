"use client";

// Games lobby additions (screen 35, backend migration 022): the next tournament, players per game,
// this month's leaders, and a sheet for admins to run a tournament. Points only, never wallet money.
import { useCallback, useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { callMoney } from "@/lib/money/db";
import { Sheet, useToast } from "@/components/ui";
import { GAME_TYPES, gameLabel } from "@/lib/games/catalog";

export type Lobby = {
  can_run: boolean;
  tournament: null | {
    id: string; title: string; game_type_id: string; starts_at: string; ends_at: string; max_players: number;
    prize_points: number; live: boolean; players: number; joined: boolean;
  };
  playing: Record<string, number>;
  leaders: { rank: number; user_id: string; username: string | null; full_name: string | null; points: number }[];
  me: { rank: number; points: number } | null;
};
type Standing = { user_id: string; username: string | null; full_name: string | null; points: number; wins: number };

const who = (u: { username: string | null; full_name: string | null }) => `@${u.username ?? (u.full_name ?? "member").split(" ")[0].toLowerCase()}`;
const when = (iso: string) => {
  const d = new Date(iso);
  const day = d.toDateString() === new Date().toDateString() ? "Today"
    : d.toLocaleDateString("en-GB", { weekday: "short" });
  return `${day} ${d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).replace(":00", "").replace(" ", "")}`;
};

export function useLobby(communityId: string | null | undefined) {
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const load = useCallback(async () => {
    const r = await callMoney<Lobby>(createClient(), "games_lobby");
    if (r.ok) setLobby({ can_run: r.can_run, tournament: r.tournament, playing: r.playing, leaders: r.leaders, me: r.me });
  }, []);
  useEffect(() => {
    if (!communityId) return;
    // Settle any tournament that just ended, then load.
    void fetch("/api/games/tournaments/settle", { method: "POST" }).catch(() => {}).finally(() => { void load(); });
    const sb = createClient();
    const ch = sb.channel(`tournaments-${communityId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_tournament_players" }, () => { void load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "game_challenges", filter: `community_id=eq.${communityId}` }, () => { void load(); })
      .subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [communityId, load]);
  return { lobby, reload: load };
}

export function TournamentCard({ lobby, reload }: { lobby: Lobby; reload: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [table, setTable] = useState<Standing[] | null>(null);
  const [runOpen, setRunOpen] = useState(false);
  const t = lobby.tournament;

  async function join(on: boolean) {
    if (!t) return;
    setBusy(true);
    const r = await callMoney(createClient(), "tournament_join", { p_id: t.id, p_join: on });
    setBusy(false);
    toast.show(r.ok ? (on ? `You're in. Win ${gameLabel(t.game_type_id as never)} games against other entrants to score.` : "You've left the tournament") : r.error);
    if (r.ok) await reload();
  }
  async function standings() {
    if (!t) return;
    const r = await callMoney<{ standings: Standing[] }>(createClient(), "tournament_standings", { p_id: t.id });
    if (r.ok) setTable(r.standings); else toast.show(r.error);
  }

  return (
    <>
      {t ? (
        <section className="c-card" style={{ background: "var(--c-ink)", color: "#fff" }}>
          <div className="c-spread c-tiny" style={{ color: "var(--c-on-dark-2)", letterSpacing: 0.4 }}>
            <span>{t.live ? "TOURNAMENT · LIVE" : "TOURNAMENT"}</span>
            <span>{t.live ? `Ends ${when(t.ends_at)}` : when(t.starts_at)}</span>
          </div>
          <div className="c-h2" style={{ color: "#fff", marginTop: 6 }}>{t.title}</div>
          <div className="c-small" style={{ color: "var(--c-on-dark)", marginTop: 2 }}>
            {t.players} of {t.max_players} players · {gameLabel(t.game_type_id as never)}
            {t.prize_points > 0 ? ` · winner gets ${t.prize_points.toLocaleString()} points` : ""}
          </div>
          <div className="c-row" style={{ gap: 8, marginTop: 14 }}>
            {t.joined ? (
              <>
                <span className="c-pill" style={{ background: "var(--c-green)", color: "#fff" }}>You&apos;re in</span>
                {!t.live && <button type="button" className="c-btn sm ghost-dark" disabled={busy} onClick={() => join(false)}>Leave</button>}
              </>
            ) : (
              <button type="button" className="c-btn" disabled={busy || t.players >= t.max_players} onClick={() => join(true)}>
                {t.players >= t.max_players ? "Full" : "Join tournament"}
              </button>
            )}
            {t.live && <button type="button" className="c-btn sm ghost-dark" onClick={standings}>Standings</button>}
          </div>
        </section>
      ) : lobby.can_run ? (
        <button type="button" className="c-card tight c-row" style={{ gap: 12, textAlign: "left", border: "1.5px dashed var(--c-line-strong)" }}
          onClick={() => setRunOpen(true)}>
          <span className="c-icon-tile"><Trophy size={18} /></span>
          <div className="c-grow"><div className="c-strong">Run a tournament</div><div className="c-small">Pick a game, a time and a points prize</div></div>
        </button>
      ) : null}

      <Sheet open={table !== null} onClose={() => setTable(null)}>
        <div className="c-h2">{t?.title} standings</div>
        <div className="c-small" style={{ margin: "4px 0 10px" }}>3 points for a win, 1 for second, in games between entrants.</div>
        <div className="c-list">
          {(table ?? []).map((s, i) => (
            <div key={s.user_id} className="c-item">
              <span style={{ width: 24, fontWeight: 700 }}>{i + 1}</span>
              <div className="c-grow"><div className="title">{who(s)}</div><div className="sub">{s.wins} {s.wins === 1 ? "win" : "wins"}</div></div>
              <span className="c-strong">{s.points}</span>
            </div>
          ))}
        </div>
      </Sheet>
      <RunTournament open={runOpen} onClose={() => setRunOpen(false)} onDone={async () => { setRunOpen(false); await reload(); }} />
      {toast.node}
    </>
  );
}

function RunTournament({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [game, setGame] = useState("whot");
  const [title, setTitle] = useState("");
  const [at, setAt] = useState("");
  const [hours, setHours] = useState(3);
  const [max, setMax] = useState(64);
  const [prize, setPrize] = useState(2000);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="c-h2" style={{ marginBottom: 12 }}>Run a tournament</div>
      <div className="c-col" style={{ gap: 12 }}>
        <div className="c-field"><label htmlFor="tg">Game</label>
          <select id="tg" className="c-input" value={game} onChange={e => setGame(e.target.value)}>
            {GAME_TYPES.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select></div>
        <div className="c-field"><label htmlFor="tt">Name</label>
          <input id="tt" className="c-input" maxLength={60} value={title} onChange={e => setTitle(e.target.value)} placeholder={`${gameLabel(game as never)} night`} /></div>
        <div className="c-grid2">
          <div className="c-field"><label htmlFor="ta">Starts</label>
            <input id="ta" className="c-input" type="datetime-local" value={at} onChange={e => setAt(e.target.value)} /></div>
          <div className="c-field"><label htmlFor="th">Runs for</label>
            <select id="th" className="c-input" value={hours} onChange={e => setHours(Number(e.target.value))}>
              {[1, 2, 3, 6, 24, 72, 168].map(h => <option key={h} value={h}>{h < 24 ? `${h} hour${h > 1 ? "s" : ""}` : `${h / 24} day${h > 24 ? "s" : ""}`}</option>)}
            </select></div>
        </div>
        <div className="c-grid2">
          <div className="c-field"><label htmlFor="tm">Players</label>
            <select id="tm" className="c-input" value={max} onChange={e => setMax(Number(e.target.value))}>
              {[8, 16, 32, 64, 128].map(n => <option key={n} value={n}>Up to {n}</option>)}
            </select></div>
          <div className="c-field"><label htmlFor="tp">Prize (points)</label>
            <input id="tp" className="c-input" inputMode="numeric" value={prize} onChange={e => setPrize(Math.min(10000, Number(e.target.value.replace(/\D/g, "") || 0)))} /></div>
        </div>
        <div className="c-tiny">Entrants score 3 points for a win and 1 for second in games against each other while it runs. Prizes are points, never money.</div>
        <button type="button" className="c-btn block lg" disabled={busy || !at} onClick={async () => {
          setBusy(true);
          const r = await callMoney(createClient(), "tournament_create", {
            p_game: game, p_title: title.trim(), p_starts_at: new Date(at).toISOString(), p_hours: hours, p_max_players: max, p_prize_points: prize,
          });
          setBusy(false);
          if (!r.ok) { toast.show(r.error); return; }
          toast.show("Tournament scheduled. Everyone's been told.");
          await onDone();
        }}>{busy ? "Scheduling…" : "Schedule it"}</button>
      </div>
      {toast.node}
    </Sheet>
  );
}

export function LeadersCard({ lobby }: { lobby: Lobby }) {
  if (!lobby.leaders.length) return null;
  const meInTop = lobby.me && lobby.me.rank <= 3;
  return (
    <section className="c-card">
      <div className="c-spread" style={{ marginBottom: 6 }}>
        <div className="c-h3">This month&apos;s leaders</div>
        <span className="c-tiny">Points only</span>
      </div>
      {lobby.leaders.map(l => (
        <div key={l.user_id} className="c-spread" style={{ padding: "10px 0" }}>
          <span><span style={{ display: "inline-block", width: 28, color: "var(--c-text-2)" }}>{l.rank}</span>{who(l)}</span>
          <span className="c-strong">{l.points.toLocaleString()}</span>
        </div>
      ))}
      {lobby.me && !meInTop && (
        <div className="c-spread" style={{ padding: "10px 10px", margin: "4px -10px 0", background: "var(--c-mint)", borderRadius: 12 }}>
          <span><span style={{ display: "inline-block", width: 28 }}>{lobby.me.rank}</span>You</span>
          <span className="c-strong">{lobby.me.points.toLocaleString()}</span>
        </div>
      )}
    </section>
  );
}
