// End-to-end: runs the Express app against the DATABASE_URL database (use the local one: bun run db:local).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { app } from "../src/app";
import { closePool, query } from "../src/lib/db";
import { normalizeNigerianPhone, normalizeUsername, validateDateOfBirth } from "../src/lib/validate";

let server: Server;
let base = "";
const suffix = String(Date.now()).slice(-7);
const phone = `0810${suffix}`; // 0810 + 7 digits = valid NG mobile
const username = `test.${suffix}`;

function client() {
  let cookie = "";
  return async (method: string, path: string, body?: unknown, ip = `10.0.${suffix.slice(-2)}.1`) => {
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", cookie, "x-forwarded-for": ip },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, json: (await res.json()) as any, setCookie: set };
  };
}

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
});

afterAll(async () => {
  const p = normalizeNigerianPhone(phone);
  await query(`DELETE FROM otp_challenges WHERE phone = $1`, [p]);
  await query(`UPDATE communities c SET member_count = member_count - 1
                 FROM community_memberships m JOIN users u ON u.id = m.user_id
                WHERE m.community_id = c.id AND u.phone = $1 AND m.status = 'active'`, [p]);
  await query(`DELETE FROM users WHERE phone = $1`, [p]);
  server.close();
  await closePool();
});

describe("validation", () => {
  test("phone numbers normalise to E.164", () => {
    expect(normalizeNigerianPhone("0803 123 4521")).toBe("+2348031234521");
    expect(normalizeNigerianPhone("803-123-4521")).toBe("+2348031234521");
    expect(normalizeNigerianPhone("+2348031234521")).toBe("+2348031234521");
    expect(() => normalizeNigerianPhone("0603 123 4521")).toThrow();
    expect(() => normalizeNigerianPhone("12345")).toThrow();
  });
  test("usernames", () => {
    expect(normalizeUsername("@Chidi.Okeke")).toBe("chidi.okeke");
    expect(() => normalizeUsername("ab")).toThrow();
    expect(() => normalizeUsername(".chidi")).toThrow();
    expect(() => normalizeUsername("chi..di")).toThrow();
    expect(() => normalizeUsername("admin")).toThrow();
  });
  test("must be 18 or older", () => {
    const now = new Date(Date.UTC(2026, 11, 17));
    expect(validateDateOfBirth("2008-12-17", now)).toBe("2008-12-17");
    expect(() => validateDateOfBirth("2008-12-18", now)).toThrow("18 or older");
    expect(() => validateDateOfBirth("1996-02-30", now)).toThrow();
  });
});

describe("sign up, onboarding, log out, log in", () => {
  const call = client();

  test("login with an unknown number is refused", async () => {
    const r = await call("POST", "/auth/otp/request", { phone, purpose: "login" });
    expect(r.status).toBe(404);
    expect(r.json.error.code).toBe("no_account");
  });

  test("signup: request code, cooldown, wrong code, right code", async () => {
    const r = await call("POST", "/auth/otp/request", { phone, purpose: "signup" });
    expect(r.status).toBe(200);
    expect(r.json.dev_code).toMatch(/^\d{6}$/);
    expect(r.json.phone).toContain("***");

    const again = await call("POST", "/auth/otp/request", { phone, purpose: "signup" });
    expect(again.status).toBe(429);
    expect(again.json.error.code).toBe("otp_cooldown");

    const wrong = r.json.dev_code === "000000" ? "111111" : "000000";
    const bad = await call("POST", "/auth/otp/verify", { phone, code: wrong });
    expect(bad.status).toBe(400);
    expect(bad.json.error.attempts_left).toBe(4);

    const ok = await call("POST", "/auth/otp/verify", { phone, code: r.json.dev_code });
    expect(ok.status).toBe(200);
    expect(ok.setCookie).toContain("HttpOnly");
    expect(ok.json.is_new).toBe(true);
    expect(ok.json.user.onboarding_step).toBe("profile");
    expect(ok.json.user.kyc_level).toBe(0);

    const reuse = await call("POST", "/auth/otp/verify", { phone, code: r.json.dev_code });
    expect(reuse.status).toBe(400);
  });

  test("profile: validation, then save", async () => {
    const avail = await call("GET", `/auth/username-available?username=${username}`);
    expect(avail.json.available).toBe(true);

    const young = await call("PUT", "/me/profile", {
      full_name: "Chidi Okeke", date_of_birth: "2015-01-01", username, birthday_visibility: "communities",
    });
    expect(young.status).toBe(400);
    expect(young.json.error.code).toBe("too_young");

    const ok = await call("PUT", "/me/profile", {
      full_name: "  Chidi   Okeke ", date_of_birth: "1996-03-14", username: `@${username}`, birthday_visibility: "communities",
    });
    expect(ok.status).toBe(200);
    expect(ok.json.user.full_name).toBe("Chidi Okeke");
    expect(ok.json.user.date_of_birth).toBe("1996-03-14");
    expect(ok.json.user.onboarding_step).toBe("community");

    const taken = await call("GET", `/auth/username-available?username=${username}`);
    expect(taken.json.available).toBe(false);

    const locked = await call("PUT", "/me/profile", {
      full_name: "Someone Else", date_of_birth: "1990-01-01", username: `x${username}`,
    });
    expect(locked.status).toBe(409);
  });

  test("community: bad code, join by code, only one community", async () => {
    const list = await call("GET", "/communities/suggested");
    expect(list.json.communities.length).toBeGreaterThanOrEqual(3);
    expect(list.json.communities[0].join_mode).toBe("open");

    const bad = await call("POST", "/me/community", { invite_code: "NOPE-000" });
    expect(bad.status).toBe(404);

    const joined = await call("POST", "/me/community", { invite_code: "allen-248" });
    expect(joined.status).toBe(200);
    expect(joined.json.community.name).toBe("Allen Avenue Residents");
    expect(joined.json.community.status).toBe("active");
    expect(joined.json.user.onboarding_step).toBe("market_role");

    const second = await call("POST", "/me/community", { community_id: list.json.communities[1].id });
    expect(second.status).toBe(409);
  });

  test("market role is set once", async () => {
    const ok = await call("PUT", "/me/market-role", { role: "borrower" });
    expect(ok.json.user.market_role).toBe("borrower");
    expect(ok.json.user.onboarding_step).toBe("done");
    const change = await call("PUT", "/me/market-role", { role: "lender" });
    expect(change.status).toBe(409);
  });

  test("logout ends the session; login brings it back", async () => {
    expect((await call("POST", "/auth/logout")).status).toBe(200);
    expect((await call("GET", "/me")).status).toBe(401);

    // Clear the cooldown from the signup code so we can request a login code right away.
    await query(`UPDATE otp_challenges SET created_at = created_at - interval '2 minutes' WHERE phone = $1`, [normalizeNigerianPhone(phone)]);
    const r = await call("POST", "/auth/otp/request", { phone: `+234${phone.slice(1)}`, purpose: "login" });
    expect(r.status).toBe(200);
    const ok = await call("POST", "/auth/otp/verify", { phone, code: r.json.dev_code });
    expect(ok.status).toBe(200);
    expect(ok.json.is_new).toBe(false);
    expect(ok.json.user.onboarding_step).toBe("done");
    expect((await call("GET", "/me")).json.user.username).toBe(username);
  });
});
