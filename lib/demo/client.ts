// Drop-in replacement for the old database client: same call shape, backed by demo data.
// Sign-in is real (lib/api.ts); the signed-in person's name, username and birthday are
// copied onto the demo profile so the existing screens show them.
import type { Me } from "@/lib/api";
import { buildFixtures, DEMO_COMMUNITY_ID, DEMO_USER_ID } from "./fixtures";
import { DemoQuery, DemoRpcCall, DemoStore } from "./query";

const g = globalThis as typeof globalThis & { __celerayDemoStore?: DemoStore };
export const demoStore: DemoStore = (g.__celerayDemoStore ??= new DemoStore(buildFixtures()));

export function applyMe(me: Me | null) {
  if (!me) return;
  const p = demoStore.table("profiles").find((r) => r.id === DEMO_USER_ID);
  if (p) {
    if (me.user.full_name) p.full_name = me.user.full_name;
    if (me.user.username) p.username = me.user.username;
    if (me.user.date_of_birth) p.date_of_birth = me.user.date_of_birth;
    p.phone = me.user.phone;
    p.kyc_level = me.user.kyc_level;
    p.market_role = me.user.market_role;
  }
  if (me.community) {
    const c = demoStore.table("sub_communities").find((r) => r.id === DEMO_COMMUNITY_ID);
    if (c) {
      c.name = me.community.name;
      c.member_count = me.community.member_count;
    }
  }
}

type DemoUser = { id: string; phone?: string; email: null; user_metadata: Record<string, any>; app_metadata: Record<string, any> };

function demoUser(me: Me | null): DemoUser | null {
  if (!me) return null;
  return { id: DEMO_USER_ID, phone: me.user.phone, email: null, user_metadata: { full_name: me.user.full_name, username: me.user.username }, app_metadata: {} };
}

let meRequest: Promise<Me | null> | null = null;

/** Browser: load the signed-in user once (cleared on sign-out). */
function loadMeInBrowser(): Promise<Me | null> {
  meRequest ??= fetch("/backend/me", { credentials: "same-origin", cache: "no-store" })
    .then(async (r) => (r.ok ? ((await r.json()) as Me) : null))
    .catch(() => null)
    .then((me) => {
      applyMe(me);
      return me;
    });
  return meRequest;
}

type DemoError = { message: string; code?: string };
const notMigrated: DemoError = { message: "This action moved to the new phone sign-in." };

export interface DemoChannel {
  on(type: string, filter: Record<string, any>, callback: (payload: any) => void): DemoChannel;
  subscribe(callback?: (status: string, err?: Error) => void): DemoChannel;
  unsubscribe(): Promise<string>;
  send(message: any): Promise<string>;
  track(state: any): Promise<string>;
  presenceState<P = any>(): Record<string, P[]>;
}

function makeChannel(): DemoChannel {
  const ch: DemoChannel = {
    on: () => ch,
    subscribe: (cb?: (status: string, err?: Error) => void) => {
      cb?.("SUBSCRIBED");
      return ch;
    },
    unsubscribe: async () => "ok",
    send: async () => "ok",
    track: async () => "ok",
    presenceState: <P = any>() => ({}) as Record<string, P[]>,
  };
  return ch;
}

export type DemoClient = ReturnType<typeof makeClient>;

export function makeClient(resolveMe: () => Promise<Me | null>) {
  return {
    from: (table: string) => new DemoQuery<any[]>(demoStore, table),
    rpc: (name: string, args: Record<string, any> = {}) => new DemoRpcCall(demoRpc(name, args)),
    channel: (_name: string, _opts?: unknown) => makeChannel(),
    removeChannel: async (_ch: unknown) => "ok",
    removeAllChannels: async () => [],
    storage: {
      // Files are not stored anywhere yet: uploads succeed, but there is no public URL.
      from: (_bucket: string) => ({
        upload: async (path: string, _file: unknown, _opts?: unknown) =>
          ({ data: { path }, error: null }) as { data: { path: string } | null; error: DemoError | null },
        getPublicUrl: (_path: string, _opts?: unknown) => ({ data: { publicUrl: "" } }),
        remove: async (_paths: string[]) => ({ data: [] as any[], error: null as DemoError | null }),
        list: async (_prefix?: string, _opts?: unknown) => ({ data: [] as any[], error: null as DemoError | null }),
        createSignedUrl: async (_path: string, _expires: number) => ({ data: { signedUrl: "" }, error: null as DemoError | null }),
      }),
    },
    auth: {
      admin: {
        getUserById: async (_id: string) => ({ data: { user: null as DemoUser | null }, error: notMigrated as DemoError | null }),
        deleteUser: async (_id: string) => ({ data: null, error: null as DemoError | null }),
      },
      getUser: async (_jwt?: string) => {
        const user = demoUser(await resolveMe());
        return { data: { user }, error: user ? null : { message: "Not signed in" } };
      },
      getSession: async () => {
        const user = demoUser(await resolveMe());
        return { data: { session: user ? { access_token: "session-cookie", user } : null }, error: null };
      },
      signOut: async () => {
        if (typeof window !== "undefined") {
          await fetch("/backend/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
          meRequest = null;
        }
        return { error: null };
      },
      onAuthStateChange: (_cb: unknown) => ({ data: { subscription: { unsubscribe() {} } } }),
      updateUser: async (_attrs: unknown) => ({ data: { user: null }, error: notMigrated }),
      signUp: async (_args: unknown) => ({ data: { user: null, session: null }, error: notMigrated }),
      signInWithPassword: async (_args: unknown) => ({ data: { user: null, session: null }, error: notMigrated }),
      signInWithOtp: async (_args: unknown) => ({ data: null, error: notMigrated }),
      verifyOtp: async (_args: unknown) => ({ data: { user: null, session: null }, error: notMigrated }),
      resend: async (_args: unknown) => ({ data: null, error: notMigrated }),
      setSession: async (_args: unknown) => ({ data: { session: null }, error: notMigrated }),
      exchangeCodeForSession: async (_code: string) => ({ data: { session: null }, error: notMigrated }),
      resetPasswordForEmail: async (_email: string) => ({ data: null, error: notMigrated }),
    },
  };
}

/** Demo answers for the database functions the pages call. */
function demoRpc(name: string, args: Record<string, any>): any {
  switch (name) {
    case "get_birthday_contribution_progress": {
      const bp = demoStore.table("birthday_progress").find((r) => r.user_id === args.p_recipient_id);
      const expected = bp?.target_amount ?? 80_000;
      const received = bp?.collected_amount ?? 0;
      return { expected, received, progress_pct: Math.round((received / expected) * 100), community_size: 248, remaining: expected - received };
    }
    case "get_target_pool_size":
      return 248;
    case "random_word_of_length": {
      const words: Record<number, string[]> = { 4: ["ajo", "gift"], 5: ["party", "smile", "cheer"], 6: ["friend", "street"], 7: ["wishing"] };
      const list = words[Number(args.p_length ?? args.length ?? 5)] ?? words[5];
      return list[Math.floor(Math.random() * list.length)];
    }
    case "join_community_by_code":
    case "leave_community":
      return { success: false, message: "Communities are managed by the new backend." };
    case "cas_game_state":
      return true;
    default:
      return null;
  }
}

/** Browser and API-route client. In the browser, the user comes from the backend session. */
export function createClient(..._ignored: unknown[]) {
  if (typeof window !== "undefined") return makeClient(loadMeInBrowser);
  // Old API routes: they act for the demo user on demo data.
  return makeClient(async () => ({ user: { id: DEMO_USER_ID } } as unknown as Me));
}
