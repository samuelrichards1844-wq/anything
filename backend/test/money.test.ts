import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

// Every money flow (wallet, dues, ajo, loans, loan requests, health, safety, streaks) against the
// real schema: Samuel's supabase/tests/004_money.test.mjs, ported in test/money/flows.ts.
test("money flows (test/money/flows.ts)", () => {
  const r = spawnSync("bun", [join(__dirname, "money", "flows.ts")], { env: process.env, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  if (r.status !== 0) console.log(out.split("\n").slice(-60).join("\n"));
  expect(out.split("\n").filter(l => l.includes("FAIL"))).toEqual([]);
  expect(out).toContain("ALL PASSED");
  expect(r.status).toBe(0);
}, 120_000);
