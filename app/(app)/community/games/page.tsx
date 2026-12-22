"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, Dices, Gamepad2, Grid3X3, HelpCircle, Layers, Plus, Shuffle, Spade } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Chips, Empty, Sheet, Skeleton, SubHeader, toneFor, useToast } from "@/components/ui";
import RoomTabs from "@/components/community/RoomTabs";
import { shortTime } from "@/lib/format";
import { LeadersCard, TournamentCard, useLobby } from "@/components/games/Tournaments";
import { DEFAULT_DURATION, GAME_TYPES, TRIVIA_CATEGORIES, gameLabel, type GameTypeId } from "@/lib/games/catalog";

type Player = { user_id: string; status: string; name: string; avatar: string | null };
type Ch = { id: string; title: string; game_type_id: string; status: string; players_needed: number; created_at: string; expires_at: string; creator_id: string; players: Player[] };

const ICON: Record<string, React.ElementType> = {
  whot: Spade, ludo: Dices, chess: Crown, trivia_duel: HelpCircle, anagrams: Shuffle, word_grid: Grid3X3, word_builder: Layers,
};
const STATUS: Record<string, string> = { open: "Waiting for players", locked: "Starting soon", in_progress: "Playing now", completed: "Finished", cancelled: "Cancelled", expired: "Expired" };

export default function GamesLobby() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const [me, setMe] = useState<{ id: string; community_id: string | null } | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [live, setLive] = useState<Ch[] | null>(null);
  const [recent, setRecent] = useState<Ch[]>([]);
  const [create, setCreate] = useState<GameTypeId | null>(null);
  const [title, setTitle] = useState("");
  const [players, setPlayers] = useState(2);
  const [category, setCategory] = useState(TRIVIA_CATEGORIES[3]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (communityId: string) => {
    const { data } = await supabase.from("game_challenges")
      .select("id,title,game_type_id,status,players_needed,created_at,expires_at,creator_id,game_challenge_players(user_id,status)")
      .eq("community_id", communityId).in("status", ["open", "locked", "in_progress", "completed", "cancelled"])
      .order("created_at", { ascending: false }).limit(30);
    type Row = Omit<Ch, "players"> & { game_challenge_players: { user_id: string; status: string }[] };
    const rows = (data || []) as unknown as Row[];
    const ids = [...new Set(rows.flatMap(r => r.game_challenge_players.map(p => p.user_id)))];
    const { data: profs } = ids.length ? await supabase.from("profiles").select("id,full_name,avatar_url").in("id", ids) : { data: [] };
    const pm = new Map((profs || []).map(p => [p.id, p]));
    const list: Ch[] = rows.map(r => ({ ...r, players: r.game_challenge_players.map(p => ({
      user_id: p.user_id, status: p.status, name: pm.get(p.user_id)?.full_name ?? "Player", avatar: pm.get(p.user_id)?.avatar_url ?? null })) }));
    setLive(list.filter(c => ["open", "locked", "in_progress"].includes(c.status) && new Date(c.expires_at).getTime() > Date.now() - 3_600_000));
    setRecent(list.filter(c => c.status === "completed").slice(0, 8));
  }, [supabase]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: p } = await supabase.from("profiles").select("id,community_id").eq("id", user.id).single();
      setMe({ id: user.id, community_id: p?.community_id ?? null });
      if (!p?.community_id) { setLive([]); return; }
      const { data: ch } = await supabase.from("community_channels").select("id").eq("community_id", p.community_id).eq("type", "games").limit(1).maybeSingle();
      setChatId(ch?.id ?? null);
      await load(p.community_id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!me?.community_id) return;
    const cid = me.community_id;
    const ch = supabase.channel(`games-lobby-${cid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_challenges", filter: `community_id=eq.${cid}` }, () => load(cid))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [me?.community_id, load, supabase]);

  const { lobby, reload } = useLobby(me?.community_id);
  const type = GAME_TYPES.find(g => g.id === create);

  async function start() {
    if (!me?.community_id || !type) return;
    setBusy("create");
    const config: Record<string, unknown> = { playerCount: players };
    if (type.needsCategory) config.category = category;
    else { config.durationSeconds = DEFAULT_DURATION[type.id] ?? 60; config.rounds = 1; }
    const res = await fetch("/api/games/create", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameTypeId: type.id, communityId: me.community_id, title: title.trim() || `${type.label} game`, config }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(null);
    if (!j.challengeId) { toast.show(j.error || "Couldn't start the game"); return; }
    router.push(`/community/games/${j.challengeId}`);
  }

  async function join(c: Ch) {
    if (c.players.some(p => p.user_id === me?.id)) { router.push(`/community/games/${c.id}`); return; }
    setBusy(c.id);
    const res = await fetch(`/api/games/${c.id}/join`, { method: "POST" });
    setBusy(null);
    if (!res.ok) { toast.show((await res.json().catch(() => ({}))).error || "Couldn't join"); return; }
    router.push(`/community/games/${c.id}`);
  }

  return (
    <main className="c-screen">
      <SubHeader title="# Games" backHref="/community" />
      {chatId && <RoomTabs tabs={[{ label: "Lobby", href: "/community/games", active: true }, { label: "Chat", href: `/community/room/${chatId}` }]} />}

      {lobby && <TournamentCard lobby={lobby} reload={reload} />}

      <div className="c-section-label">Play now</div>
      {live === null ? <Skeleton h={80} /> : live.length === 0 ? (
        <div className="c-card c-small">No games running. Start one below and your community can join.</div>
      ) : (
        <section className="c-list">
          {live.map(c => {
            const Icon = ICON[c.game_type_id] || Gamepad2;
            const active = c.players.filter(p => p.status !== "left");
            const mine = active.some(p => p.user_id === me?.id);
            return (
              <div key={c.id} className="c-item">
                <span className="c-icon-tile"><Icon size={18} /></span>
                <div className="c-grow">
                  <div className="title c-ellipsis">{c.title}</div>
                  <div className="sub">{gameLabel(c.game_type_id)} · {active.length}/{c.players_needed} · {STATUS[c.status]}</div>
                  <div className="c-row" style={{ gap: 0, marginTop: 6 }}>
                    {active.slice(0, 5).map((p, i) => (
                      <span key={p.user_id} style={{ marginLeft: i ? -8 : 0, border: "2px solid #fff", borderRadius: "50%" }}>
                        <Avatar size="sm" name={p.name} src={p.avatar} tone={toneFor(p.user_id)} />
                      </span>
                    ))}
                  </div>
                </div>
                <button type="button" className={`c-btn sm${mine ? " outline-green" : ""}`} disabled={busy === c.id || (!mine && c.status !== "open")}
                  onClick={() => join(c)}>{mine ? "Open" : c.status === "open" ? "Join" : "Watch"}</button>
              </div>
            );
          })}
        </section>
      )}

      <div className="c-section-label">Start a game</div>
      <section className="c-grid3">
        {GAME_TYPES.map(g => {
          const Icon = ICON[g.id] || Gamepad2;
          return (
            <button key={g.id} type="button" className="c-card tight" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center" }}
              onClick={() => { setCreate(g.id); setPlayers(g.players[0]); setTitle(""); }}>
              <span className="c-icon-tile"><Icon size={20} /></span>
              <span style={{ fontWeight: 600, fontSize: 13.5 }}>{g.label}</span>
              {lobby && <span className="c-tiny">{lobby.playing[g.id] ?? 0} playing</span>}
            </button>
          );
        })}
      </section>

      {recent.length > 0 && <>
        <div className="c-section-label">Recent games</div>
        <section className="c-list">
          {recent.map(c => (
            <button key={c.id} type="button" className="c-item" onClick={() => router.push(`/community/games/${c.id}`)}>
              <div className="c-grow">
                <div className="title c-ellipsis">{c.title}</div>
                <div className="sub">{gameLabel(c.game_type_id)} · {c.players.length} players</div>
              </div>
              <span className="c-tiny">{shortTime(c.created_at)}</span>
            </button>
          ))}
        </section>
      </>}

      {lobby && <LeadersCard lobby={lobby} />}

      {live !== null && !me?.community_id && (
        <Empty icon={<Gamepad2 size={20} />} title="Join a community to play" body="Games are played with the people in your community." />
      )}
      <div className="c-tiny" style={{ textAlign: "center" }}>Games are for points, never wallet money.</div>

      <Sheet open={!!create} onClose={() => setCreate(null)}>
        {type && <>
          <div className="c-h2">{type.label}</div>
          <div className="c-small" style={{ margin: "4px 0 14px" }}>{type.description}</div>
          <div className="c-col" style={{ gap: 14 }}>
            <div className="c-field"><label htmlFor="gt">Name your game</label>
              <input id="gt" className="c-input" value={title} maxLength={60} onChange={e => setTitle(e.target.value)} placeholder={`${type.label} night`} /></div>
            {type.players[1] > type.players[0] && (
              <div className="c-field"><label>Players</label>
                <Chips value={String(players)} onChange={v => setPlayers(Number(v))} variant="green"
                  options={Array.from({ length: type.players[1] - type.players[0] + 1 }, (_, i) => {
                    const n = type.players[0] + i; return { value: String(n), label: String(n) };
                  })} /></div>
            )}
            {type.needsCategory && (
              <div className="c-field"><label>Category</label>
                <Chips value={category} onChange={setCategory} variant="green" options={TRIVIA_CATEGORIES.map(c => ({ value: c, label: c }))} /></div>
            )}
            <button type="button" className="c-btn block" disabled={busy === "create"} onClick={start}>
              <Plus size={17} /> {busy === "create" ? "Creating…" : "Create and invite"}
            </button>
          </div>
        </>}
      </Sheet>
      {toast.node}
    </main>
  );
}
