// Query gateway: translation to SQL, row-level security, private columns and functions.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { app } from "../src/app";
import { SESSION_COOKIE } from "../src/lib/config";
import { hmac } from "../src/lib/crypto";
import { closePool, query } from "../src/lib/db";

let server: Server;
let base = "";
const suffix = String(Date.now()).slice(-6);
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
let communityId = "";
const SERVICE = process.env.SERVICE_KEY!;

async function makeUser(name: string, phoneTail: string, dob: string) {
  const { rows } = await query<{ id: string }>(
    `INSERT INTO users (phone, full_name, username, date_of_birth, onboarding_step)
     VALUES ($1, $2, $3, $4, 'done') RETURNING id`,
    [`+234813${phoneTail}${suffix.slice(0, 1)}`, name, `${name.toLowerCase().split(" ")[0]}${suffix}`, dob],
  );
  const token = `test-token-${name}-${suffix}-padding-padding`;
  await query(`INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [rows[0].id, hmac(`session:${token}`)]);
  return { id: rows[0].id, token };
}

async function db(who: "ada" | "bayo" | "anon" | "service", body: Record<string, unknown>, path = "/db/query") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (who === "service") headers["x-service-key"] = SERVICE;
  else if (who !== "anon") headers.cookie = `${SESSION_COOKIE}=${tokens[who]}`;
  const res = await fetch(base + path, { method: "POST", headers, body: JSON.stringify(body) });
  return res.json() as Promise<{ data: any; error: any; count: number | null; status: number }>;
}

beforeAll(async () => {
  await new Promise<void>((resolve) => { server = app.listen(0, () => resolve()); });
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  const ada = await makeUser("Ada Test", suffix.slice(1, 6), "1995-03-10");
  const bayo = await makeUser("Bayo Test", suffix.slice(2, 6) + "7", "1990-07-21");
  ids.ada = ada.id; tokens.ada = ada.token; ids.bayo = bayo.id; tokens.bayo = bayo.token;
  const { rows } = await query<{ id: string }>(
    `INSERT INTO sub_communities (name, community_code, join_mode) VALUES ($1, $2, 'open') RETURNING id`,
    [`Test Street ${suffix}`, `TST${suffix}`]);
  communityId = rows[0].id;
});

afterAll(async () => {
  await query(`DELETE FROM users WHERE id = ANY($1)`, [Object.values(ids)]);
  await query(`DELETE FROM sub_communities WHERE id = $1`, [communityId]);
  server.close();
  await closePool();
});

describe("gateway", () => {
  test("auth tables are never served", async () => {
    const r = await db("service", { table: "users", op: "select" });
    expect(r.error?.code).toBe("42P01");
    const s = await db("ada", { table: "sessions", op: "select" });
    expect(s.error?.code).toBe("42P01");
  });

  test("join by code schedules birthday contributions both ways", async () => {
    for (const who of ["ada", "bayo"] as const) {
      const r = await db("service", { args: { p_user_id: ids[who], p_code: `tst${suffix}` } }, "/db/rpc/join_community_by_code");
      expect(r.error).toBeNull();
      expect(r.data.success).toBe(true);
    }
    const sc = await db("ada", {
      table: "scheduled_contributions", op: "select",
      select: "id, amount, due_date, status, recipient:recipient_id(full_name), profiles!contributor_id(full_name)",
      filters: [{ col: "contributor_id", op: "eq", value: ids.ada }],
    });
    expect(sc.error).toBeNull();
    expect(sc.data).toHaveLength(1);
    expect(sc.data[0].recipient.full_name).toBe("Bayo Test");
    expect(sc.data[0].profiles.full_name).toBe("Ada Test");
    expect(typeof sc.data[0].amount).toBe("number");
  });

  test("one-to-many embeds, counts and single()", async () => {
    const r = await db("ada", {
      table: "sub_communities", op: "select",
      select: "name, member_count, community_members(user_id, profiles(full_name)), community_channels(count)",
      filters: [{ col: "id", op: "eq", value: communityId }], single: "single",
    });
    expect(r.error).toBeNull();
    expect(r.data.member_count).toBe(2);
    expect(r.data.community_members).toHaveLength(2);
    expect(r.data.community_channels[0].count).toBe(4);
    const none = await db("ada", { table: "sub_communities", op: "select", filters: [{ col: "id", op: "eq", value: ids.ada }], single: "single" });
    expect(none.error?.code).toBe("PGRST116");
  });

  test("private profile columns are hidden from other users", async () => {
    await query(`UPDATE profiles SET wallet_balance = 5000, phone = '+2348000000000' WHERE id = $1`, [ids.bayo]);
    const other = await db("ada", { table: "profiles", op: "select", select: "*", filters: [{ col: "id", op: "eq", value: ids.bayo }], single: "single" });
    expect(other.data.full_name).toBe("Bayo Test");
    expect(other.data.wallet_balance).toBeNull();
    expect(other.data.phone).toBeNull();
    const self = await db("bayo", { table: "profiles", op: "select", select: "wallet_balance", filters: [{ col: "id", op: "eq", value: ids.bayo }], single: "single" });
    expect(self.data.wallet_balance).toBe(5000);
  });

  test("users cannot raise their own balance or edit others", async () => {
    const own = await db("ada", { table: "profiles", op: "update", values: { wallet_balance: 1e9 }, filters: [{ col: "id", op: "eq", value: ids.ada }] });
    expect(own.error?.code).toBe("42501");
    const bio = await db("ada", { table: "profiles", op: "update", values: { bio: "hi" }, filters: [{ col: "id", op: "eq", value: ids.bayo }], returning: true, select: "id" });
    expect(bio.data).toHaveLength(0);
    const mine = await db("ada", { table: "profiles", op: "update", values: { bio: "Allen Avenue" }, filters: [{ col: "id", op: "eq", value: ids.ada }], returning: true, select: "bio" });
    expect(mine.data[0].bio).toBe("Allen Avenue");
  });

  test("row-level security on messages and notifications", async () => {
    const dm = await db("ada", { table: "direct_messages", op: "insert", values: { sender_id: ids.ada, receiver_id: ids.bayo, content: "hello" }, returning: true, select: "id, content" });
    expect(dm.error).toBeNull();
    const forged = await db("ada", { table: "direct_messages", op: "insert", values: { sender_id: ids.bayo, receiver_id: ids.ada, content: "fake" } });
    expect(forged.error?.code).toBe("42501");
    const seen = await db("bayo", { table: "direct_messages", op: "select", select: "content", filters: [{ col: "sender_id", op: "eq", value: ids.ada }] });
    expect(seen.data.map((m: any) => m.content)).toEqual(["hello"]);
    await db("service", { table: "notifications", op: "insert", values: [{ user_id: ids.bayo, title: "for bayo" }] });
    const peek = await db("ada", { table: "notifications", op: "select", filters: [{ col: "user_id", op: "eq", value: ids.bayo }] });
    expect(peek.data).toHaveLength(0);
    const count = await db("bayo", { table: "notifications", op: "select", select: "id", count: "exact", head: true, filters: [{ col: "is_read", op: "eq", value: false }] });
    expect(count.count).toBe(1);
  });

  test("or-strings, in, ilike, order, limit, upsert and delete", async () => {
    const r = await db("ada", {
      table: "profiles", op: "select", select: "full_name",
      filters: [{ or: `full_name.ilike.*bayo*,username.eq.nobody` }, { col: "id", op: "in", value: [ids.ada, ids.bayo] }],
      order: [{ col: "full_name", ascending: true }], limit: 5,
    });
    expect(r.data).toEqual([{ full_name: "Bayo Test" }]);
    const up1 = await db("ada", { table: "saved_birthdays", op: "upsert", values: { user_id: ids.ada, saved_user_id: ids.bayo }, onConflict: "user_id,saved_user_id" });
    const up2 = await db("ada", { table: "saved_birthdays", op: "upsert", values: { user_id: ids.ada, saved_user_id: ids.bayo }, onConflict: "user_id,saved_user_id" });
    expect(up1.error).toBeNull();
    expect(up2.error).toBeNull();
    const noWhere = await db("ada", { table: "saved_birthdays", op: "delete" });
    expect(noWhere.error?.code).toBe("21000");
    const del = await db("ada", { table: "saved_birthdays", op: "delete", filters: [{ col: "saved_user_id", op: "eq", value: ids.bayo }], returning: true, select: "id" });
    expect(del.data).toHaveLength(1);
  });

  test("functions: browser may read progress but not move money", async () => {
    const prog = await db("ada", { args: { p_recipient_id: ids.bayo } }, "/db/rpc/get_birthday_contribution_progress");
    expect(prog.error).toBeNull();
    expect(prog.data.community_size).toBe(1);
    const credit = await db("ada", { args: { p_user_id: ids.ada, p_amount: 1000 } }, "/db/rpc/credit_wallet");
    expect(credit.error?.code).toBe("42501");
  });

  test("contribution moves money and shows in progress", async () => {
    await db("service", { args: { p_user_id: ids.ada, p_amount: 20000 } }, "/db/rpc/credit_wallet");
    const r = await db("service", { args: { p_contributor_id: ids.ada, p_recipient_id: ids.bayo, p_amount: 1000, p_message: "HBD" } }, "/db/rpc/submit_birthday_contribution");
    expect(r.data.success).toBe(true);
    expect(r.data.new_balance).toBe(19000);
    const prog = await db("bayo", { args: { p_recipient_id: ids.bayo } }, "/db/rpc/get_birthday_contribution_progress");
    expect(prog.data.received).toBe(1000);
    expect(prog.data.progress_pct).toBe(100);
    const broke = await db("service", { args: { p_contributor_id: ids.bayo, p_recipient_id: ids.ada, p_amount: 10000 } }, "/db/rpc/submit_birthday_contribution");
    expect(broke.data.success).toBe(false);
  });
});
