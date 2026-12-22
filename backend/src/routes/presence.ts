import { Router } from "express";
import { ApiError } from "../lib/errors";
import { requireSession } from "../lib/session";

// Presence for typing indicators (the channel shim's track / presenceState).
// Kept in memory: it only matters for a few seconds, so a restart losing it is fine.
// With more than one backend instance this would move to Postgres or Redis.
//
// A topic must name the caller (it contains their user id, like "dm2-pres-<a>_<b>"), so
// members can only see presence in conversations they are part of.

type Entry = { state: Record<string, unknown>; until: number };
const TTL_MS = 12_000;
const topics = new Map<string, Map<string, Entry>>();

function sweep(topic: string) {
  const t = topics.get(topic);
  if (!t) return;
  const now = Date.now();
  for (const [k, e] of t) if (e.until < now) t.delete(k);
  if (!t.size) topics.delete(topic);
}
setInterval(() => { for (const k of [...topics.keys()]) sweep(k); }, 30_000).unref?.();

function snapshot(topic: string) {
  sweep(topic);
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const [k, e] of topics.get(topic) ?? []) out[k] = [e.state];
  return out;
}

function checkTopic(topic: unknown, userId: string): string {
  if (typeof topic !== "string" || topic.length > 200 || !/^[A-Za-z0-9_:.-]+$/.test(topic)) {
    throw new ApiError(400, "bad_topic", "Bad topic");
  }
  if (!topic.includes(userId)) throw new ApiError(403, "forbidden", "Not your conversation");
  return topic;
}

export const presence = Router();
presence.use(requireSession);

/** Track (state) or just read (no state). Returns everyone present in the topic. */
presence.post("/", (req, res) => {
  const userId = req.userId!;
  const topic = checkTopic(req.body?.topic, userId);
  const state = req.body?.state;
  if (state && typeof state === "object" && !Array.isArray(state)) {
    if (JSON.stringify(state).length > 1000) throw new ApiError(400, "too_big", "Presence state too big");
    if (!topics.has(topic)) topics.set(topic, new Map());
    topics.get(topic)!.set(userId, { state: { ...state, user_id: userId }, until: Date.now() + TTL_MS });
  }
  res.json({ state: snapshot(topic) });
});

presence.post("/leave", (req, res) => {
  const userId = req.userId!;
  const topic = checkTopic(req.body?.topic, userId);
  topics.get(topic)?.delete(userId);
  res.json({ state: snapshot(topic) });
});
