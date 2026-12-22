// Data client for the whole app, with the same call shape the old Supabase client had:
// from(), rpc(), channel(), storage and auth. Everything goes to the Celeray backend:
//   browser       -> /backend/* with the session cookie (row-level security applies)
//   server code   -> BACKEND_URL with the service key (admin access, like the old service role)
//   server pages  -> see lib/db/server.ts (acts as the signed-in user)
import type { Me } from "@/lib/api";
import { DbQuery, DbRpcCall, type DbError, type Result, type Transport } from "./query";

export type { Result, DbError } from "./query";

const isBrowser = typeof window !== "undefined";

function serverBase() {
  return (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/$/, "");
}

/** Build a transport: browser (cookie), service (key) or forwarded session cookie. */
export function makeTransport(mode: { kind: "browser" } | { kind: "service" } | { kind: "cookie"; cookie: string | null }): Transport {
  return async (path, body) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    let url: string;
    if (mode.kind === "browser") {
      url = `/backend${path}`;
    } else {
      url = serverBase() + path;
      if (mode.kind === "service") {
        const key = process.env.SERVICE_KEY;
        if (key) headers["x-service-key"] = key;
      } else if (mode.cookie) {
        headers.cookie = mode.cookie;
      }
    }
    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        credentials: mode.kind === "browser" ? "same-origin" : undefined,
        cache: "no-store",
      });
      if (!res.ok && !res.headers.get("content-type")?.includes("json")) {
        return { data: null, error: { message: `Backend error ${res.status}` }, count: null, status: res.status };
      }
      return (await res.json()) as Result<any>;
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : "Network error" }, count: null, status: 0 };
    }
  };
}

// ── Live updates (polls /db/changes; replaces Supabase Realtime) ─────────────────
type Payload = { eventType: "INSERT" | "UPDATE" | "DELETE"; new: Record<string, any>; old: Record<string, any>; table: string; schema: string; commit_timestamp: string };
type Sub = { event: string; table: string; filter?: { col: string; value: string }; cb: (p: Payload) => void };

const hub = {
  subs: new Set<Sub>(),
  cursor: null as number | null,
  timer: null as ReturnType<typeof setTimeout> | null,
  running: false,
  start() {
    if (!isBrowser || this.timer || this.running) return;
    this.timer = setTimeout(() => this.tick(), 300);
  },
  async tick() {
    this.timer = null;
    if (!this.subs.size) { this.cursor = null; return; }
    this.running = true;
    try {
      if (document.visibilityState === "visible") {
        const tables = [...new Set([...this.subs].map((s) => s.table))];
        const res = await fetch("/backend/db/changes", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ since: this.cursor, tables }),
        });
        if (res.ok) {
          const body = (await res.json()) as { cursor: number | null; changes: { table: string; eventType: Payload["eventType"]; new: any; old: any }[] };
          for (const c of body.changes) {
            const payload: Payload = { ...c, schema: "public", commit_timestamp: new Date().toISOString() };
            const row = c.eventType === "DELETE" ? c.old : c.new;
            for (const s of this.subs) {
              if (s.table !== c.table) continue;
              if (s.event !== "*" && s.event !== c.eventType) continue;
              if (s.filter && String(row?.[s.filter.col]) !== s.filter.value) continue;
              try { s.cb(payload); } catch (err) { console.error(err); }
            }
          }
          if (body.cursor != null) this.cursor = body.cursor;
        }
      }
    } catch {
      // offline: try again next tick
    } finally {
      this.running = false;
      if (this.subs.size) this.timer = setTimeout(() => this.tick(), 3000);
    }
  },
};

export interface DbChannel {
  on(type: string, filter: Record<string, any>, callback: (payload: any) => void): DbChannel;
  subscribe(callback?: (status: string, err?: Error) => void): DbChannel;
  unsubscribe(): Promise<string>;
  send(message: any): Promise<string>;
  track(state: any): Promise<string>;
  untrack(): Promise<string>;
  presenceState<P = any>(): Record<string, P[]>;
}

/** Presence (typing dots): polls backend /presence while a channel with presence handlers is open. */
async function presenceCall(path: "" | "/leave", topic: string, state?: unknown): Promise<Record<string, any[]> | null> {
  if (!isBrowser) return null;
  try {
    const res = await fetch(`/backend/presence${path}`, {
      method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify({ topic, state }),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { state: Record<string, any[]> }).state;
  } catch { return null; }
}

function makeChannel(name = ""): DbChannel {
  const mine: Sub[] = [];
  const onPresence: { event: string; cb: (p: any) => void }[] = [];
  let pState: Record<string, any[]> = {};
  let tracked: unknown = undefined;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let live = false;

  function apply(next: Record<string, any[]> | null) {
    if (!next) return;
    const before = JSON.stringify(pState), after = JSON.stringify(next);
    if (before === after) return;
    const old = pState;
    pState = next;
    for (const h of onPresence) {
      if (h.event === "sync") h.cb({});
      if (h.event === "join") for (const k of Object.keys(next)) if (!old[k]) h.cb({ key: k, newPresences: next[k] });
      if (h.event === "leave") for (const k of Object.keys(old)) if (!next[k]) h.cb({ key: k, leftPresences: old[k] });
    }
  }
  async function poll() {
    timer = null;
    if (!live) return;
    if (typeof document === "undefined" || document.visibilityState !== "hidden") apply(await presenceCall("", name, tracked));
    if (live) timer = setTimeout(poll, 2500);
  }
  function startPresence() {
    if (live || !isBrowser || !name) return;
    live = true;
    void poll();
  }

  const ch: DbChannel = {
    on(type, filter, callback) {
      if (type === "postgres_changes" && filter?.table) {
        const m = typeof filter.filter === "string" ? filter.filter.match(/^([a-z_]+)=eq\.(.+)$/) : null;
        mine.push({ event: filter.event ?? "*", table: filter.table, filter: m ? { col: m[1], value: m[2] } : undefined, cb: callback });
      }
      if (type === "presence") onPresence.push({ event: filter?.event ?? "sync", cb: callback });
      // broadcast: not available (nothing in the app relies on it).
      return ch;
    },
    subscribe(cb) {
      for (const s of mine) hub.subs.add(s);
      if (mine.length) hub.start();
      if (onPresence.length) startPresence();
      cb?.("SUBSCRIBED");
      return ch;
    },
    async unsubscribe() {
      for (const s of mine) hub.subs.delete(s);
      if (live) {
        live = false;
        if (timer) clearTimeout(timer);
        if (tracked !== undefined) void presenceCall("/leave", name);
      }
      return "ok";
    },
    send: async () => "ok",
    async track(state) {
      tracked = state;
      if (!live) startPresence();
      else apply(await presenceCall("", name, state));
      return "ok";
    },
    async untrack() {
      tracked = undefined;
      apply(await presenceCall("/leave", name));
      return "ok";
    },
    presenceState: <P = any>() => pState as Record<string, P[]>,
  };
  return ch;
}

// ── Storage (backend /storage; replaces Supabase Storage) ───────────────────────
function makeStorage(mode: "browser" | "service" | "cookie", cookie: string | null) {
  const base = () => (isBrowser ? "/backend" : serverBase());
  const headers = (extra: Record<string, string> = {}) => {
    const h: Record<string, string> = { ...extra };
    if (mode === "service" && process.env.SERVICE_KEY) h["x-service-key"] = process.env.SERVICE_KEY;
    if (mode === "cookie" && cookie) h.cookie = cookie;
    return h;
  };
  return {
    from: (bucket: string) => ({
      async upload(path: string, file: Blob | ArrayBuffer | Uint8Array | string, opts: { contentType?: string; upsert?: boolean } = {}) {
        const type = opts.contentType ?? (typeof Blob !== "undefined" && file instanceof Blob ? file.type : "") ?? "application/octet-stream";
        try {
          const res = await fetch(`${base()}/storage/${bucket}/upload?path=${encodeURIComponent(path)}&upsert=${opts.upsert ? "true" : "false"}`, {
            method: "POST",
            headers: headers({ "content-type": type || "application/octet-stream" }),
            body: file as BodyInit,
            credentials: isBrowser ? "same-origin" : undefined,
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) return { data: null, error: { message: body?.error?.message ?? `Upload failed (${res.status})` } as DbError };
          return { data: body.data as { path: string; fullPath: string; id: string }, error: null };
        } catch (err) {
          return { data: null, error: { message: err instanceof Error ? err.message : "Upload failed" } as DbError };
        }
      },
      getPublicUrl(path: string, _opts?: unknown) {
        const rel = `/backend/storage/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
        const origin = isBrowser ? "" : (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
        return { data: { publicUrl: origin + rel } };
      },
      async remove(paths: string[]) {
        const res = await fetch(`${base()}/storage/${bucket}/remove`, {
          method: "POST", headers: headers({ "content-type": "application/json" }),
          body: JSON.stringify({ paths }), credentials: isBrowser ? "same-origin" : undefined,
        }).catch(() => null);
        const body = res ? await res.json().catch(() => ({})) : {};
        return { data: (body.data ?? []) as any[], error: res?.ok ? null : ({ message: "Delete failed" } as DbError) };
      },
      async list(prefix?: string, opts: { limit?: number } = {}) {
        const res = await fetch(`${base()}/storage/${bucket}/list`, {
          method: "POST", headers: headers({ "content-type": "application/json" }),
          body: JSON.stringify({ prefix: prefix ?? "", limit: opts.limit }), credentials: isBrowser ? "same-origin" : undefined,
        }).catch(() => null);
        const body = res ? await res.json().catch(() => ({})) : {};
        return { data: (body.data ?? []) as any[], error: res?.ok ? null : ({ message: "List failed" } as DbError) };
      },
      async createSignedUrl(path: string, _expires: number) {
        // Files are served publicly (as the old public buckets were).
        const rel = `/backend/storage/${bucket}/${path}`;
        return { data: { signedUrl: rel }, error: null as DbError | null };
      },
    }),
  };
}

// ── Auth (sessions come from the phone sign-in; see lib/api.ts) ─────────────────
type AuthUser = { id: string; phone?: string; email: null; user_metadata: Record<string, any>; app_metadata: Record<string, any>; created_at?: string };

function toAuthUser(me: Me | null): AuthUser | null {
  if (!me) return null;
  return {
    id: me.user.id,
    phone: me.user.phone,
    email: null,
    user_metadata: { full_name: me.user.full_name, username: me.user.username },
    app_metadata: {},
    created_at: me.user.created_at,
  };
}

const moved: DbError = { message: "Sign-in moved to phone and one-time code." };

let meRequest: Promise<Me | null> | null = null;
/** Browser: load the signed-in user once (cleared on sign-out). */
function loadMeInBrowser(): Promise<Me | null> {
  meRequest ??= fetch("/backend/me", { credentials: "same-origin", cache: "no-store" })
    .then(async (r) => (r.ok ? ((await r.json()) as Me) : null))
    .catch(() => null);
  return meRequest;
}

export type DbClient = ReturnType<typeof makeClient>;

export function makeClient(send: Transport, resolveMe: () => Promise<Me | null>, storageMode: "browser" | "service" | "cookie", cookie: string | null = null) {
  return {
    from: (table: string) => new DbQuery<any[]>(send, table),
    rpc: (name: string, args: Record<string, any> = {}) => new DbRpcCall(send, name, args),
    channel: (name: string, _opts?: unknown) => makeChannel(name),
    removeChannel: async (ch: DbChannel | null | undefined) => { await ch?.unsubscribe(); return "ok"; },
    removeAllChannels: async () => { hub.subs.clear(); return []; },
    storage: makeStorage(storageMode, cookie),
    auth: {
      admin: {
        getUserById: async (id: string) => {
          const r = await send("/db/query", { table: "profiles", op: "select", select: "id, phone, full_name, username, created_at", filters: [{ col: "id", op: "eq", value: id }], single: "maybe" });
          const p = r.data as Record<string, any> | null;
          return {
            data: { user: p ? ({ id: p.id, phone: p.phone, email: null, user_metadata: { full_name: p.full_name, username: p.username }, app_metadata: {}, created_at: p.created_at } as AuthUser) : null },
            error: r.error,
          };
        },
        // Account deletion goes through the backend (POST /me/delete).
        deleteUser: async (_id: string) => ({ data: null, error: null as DbError | null }),
      },
      getUser: async (_jwt?: string) => {
        const user = toAuthUser(await resolveMe());
        return { data: { user }, error: user ? null : ({ message: "Not signed in" } as DbError) };
      },
      // Supabase's getClaims: the session's user id as `sub` (checked by the backend).
      getClaims: async (_jwt?: string) => {
        const me = await resolveMe();
        return { data: me ? { claims: { sub: me.user.id, phone: me.user.phone } } : null, error: me ? null : ({ message: "Not signed in" } as DbError) };
      },
      getSession: async () => {
        const user = toAuthUser(await resolveMe());
        return { data: { session: user ? { access_token: "session-cookie", user } : null }, error: null };
      },
      signOut: async () => {
        if (isBrowser) {
          await fetch("/backend/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
          meRequest = null;
          hub.subs.clear();
        }
        return { error: null };
      },
      onAuthStateChange: (_cb: unknown) => ({ data: { subscription: { unsubscribe() {} } } }),
      updateUser: async (_attrs: unknown) => ({ data: { user: null }, error: moved }),
      signUp: async (_args: unknown) => ({ data: { user: null, session: null }, error: moved }),
      signInWithPassword: async (_args: unknown) => ({ data: { user: null, session: null }, error: moved }),
      signInWithOtp: async (_args: unknown) => ({ data: null, error: moved }),
      verifyOtp: async (_args: unknown) => ({ data: { user: null, session: null }, error: moved }),
      resend: async (_args: unknown) => ({ data: null, error: moved }),
      setSession: async (_args: unknown) => ({ data: { session: null }, error: moved }),
      exchangeCodeForSession: async (_code: string) => ({ data: { session: null }, error: moved }),
      resetPasswordForEmail: async (_email: string) => ({ data: null, error: moved }),
    },
  };
}

/**
 * Browser: acts as the signed-in user. Server code (API routes, cron, libs): admin access
 * with the service key, as the old service-role client had. Arguments are ignored.
 */
export function createClient(..._ignored: unknown[]) {
  if (isBrowser) return makeClient(makeTransport({ kind: "browser" }), loadMeInBrowser, "browser");
  return makeClient(makeTransport({ kind: "service" }), async () => null, "service");
}
