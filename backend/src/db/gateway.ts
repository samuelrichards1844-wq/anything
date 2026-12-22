// Query gateway: turns the chainable query plans the frontend builds
// (from().select().eq()...) into one parameterised SQL statement, the way PostgREST did
// for Celeray 1. Identifiers are checked against the schema; values are always bound.
import type { PoolClient } from "pg";
import { loadMeta, type Meta } from "./meta";

export type Filter = { col: string; op: string; value: unknown; negate?: boolean };
export type OrGroup = { or: string; table?: string };
export type Order = { col: string; ascending?: boolean; nullsFirst?: boolean; table?: string };
export type Plan = {
  table: string;
  op: "select" | "insert" | "update" | "upsert" | "delete";
  select?: string | null;
  returning?: boolean;
  filters?: (Filter | OrGroup)[];
  order?: Order[];
  limit?: number | null;
  offset?: number | null;
  embedLimits?: Record<string, number>;
  single?: "single" | "maybe" | null;
  count?: "exact" | "planned" | "estimated" | null;
  head?: boolean;
  values?: Record<string, unknown> | Record<string, unknown>[] | null;
  onConflict?: string | null;
  ignoreDuplicates?: boolean;
};
export type Caller = { kind: "service" } | { kind: "user"; userId: string } | { kind: "anon" };
export type DbError = { message: string; code?: string; details?: string | null; hint?: string | null };
export type DbResult = { data: unknown; error: DbError | null; count: number | null; status: number };

// Tables the gateway never serves, whoever asks.
const HIDDEN = new Set(["users", "sessions", "otp_challenges", "storage_objects", "schema_migrations", "change_log"]);
// Profile columns only the owner (or staff / server code) can see.
const PRIVATE: Record<string, Set<string>> = {
  profiles: new Set(["phone", "nin_hash", "kyc_reference", "kyc_provider", "verified_name", "verified_dob",
    "shipping_address", "shipping_phone", "wallet_balance", "balance_locked", "notification_preferences", "referred_by"]),
};

export class GatewayError extends Error {
  constructor(message: string, public code = "PGRST100", public status = 400) {
    super(message);
  }
}

const IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

function splitTop(s: string, sep = ","): string[] {
  const out: string[] = [];
  let depth = 0, cur = "", inQuote = false;
  for (const ch of s) {
    if (ch === '"') inQuote = !inQuote;
    if (!inQuote && ch === "(") depth++;
    if (!inQuote && ch === ")") depth--;
    if (!inQuote && ch === sep && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const singular = (t: string) => (t.endsWith("ies") ? t.slice(0, -3) + "y" : t.replace(/s$/, ""));

type Ctx = { meta: Meta; params: unknown[]; aliasN: number; caller: Caller; warnings: string[] };
const bind = (ctx: Ctx, v: unknown) => { ctx.params.push(v); return `$${ctx.params.length}`; };
const nextAlias = (ctx: Ctx) => `t${ctx.aliasN++}`;

function columns(ctx: Ctx, table: string) {
  const cols = ctx.meta.tables.get(table);
  if (!cols || HIDDEN.has(table)) throw new GatewayError(`relation "${table}" does not exist`, "42P01", 404);
  return cols;
}

/** Column expression with private-column masking, or null if the column does not exist. */
function colExpr(ctx: Ctx, table: string, alias: string, col: string): string | null {
  // JSON paths: data->a->>b
  const m = col.match(/^([a-zA-Z_][a-zA-Z0-9_]*)((?:->>?[a-zA-Z0-9_]+)*)$/);
  if (!m) throw new GatewayError(`invalid column "${col}"`);
  const [, name, path] = m;
  if (!columns(ctx, table).has(name)) {
    ctx.warnings.push(`${table}.${name}`);
    return null;
  }
  let expr = `${alias}.${q(name)}`;
  if (ctx.caller.kind !== "service" && PRIVATE[table]?.has(name)) {
    const self = ctx.caller.kind === "user" ? `${alias}."id" = auth.uid() OR is_app_admin()` : "false";
    expr = `(CASE WHEN ${self} THEN ${expr} END)`;
  }
  if (path) {
    for (const seg of path.match(/->>?[a-zA-Z0-9_]+/g)!) {
      const op = seg.startsWith("->>") ? "->>" : "->";
      const key = seg.slice(op.length);
      expr += /^\d+$/.test(key) ? `${op}${key}` : `${op}'${key}'`;
    }
  }
  return expr;
}

// ── select lists and embeds ──────────────────────────────────────────────────────
type Rel = { kind: "one"; fkCol: string; refTable: string; refCol: string } | { kind: "many"; table: string; fkCol: string; refCol: string };

function resolveRelation(ctx: Ctx, source: string, target: string, hint?: string): { table: string; rel: Rel } | null {
  const fks = ctx.meta.foreignKeys;
  // alias:fk_column(...) — the embed names a foreign-key column of the source table.
  const viaCol = fks.find((f) => f.table === source && f.column === target);
  if (viaCol && !ctx.meta.tables.has(target)) {
    return { table: viaCol.refTable, rel: { kind: "one", fkCol: viaCol.column, refTable: viaCol.refTable, refCol: viaCol.refColumn } };
  }
  if (!ctx.meta.tables.has(target)) return null;
  const matchesHint = (f: { name: string; column: string }) => !hint || f.column === hint || f.name === hint;
  const toOne = fks.filter((f) => f.table === source && f.refTable === target && matchesHint(f));
  const toMany = fks.filter((f) => f.table === target && f.refTable === source && matchesHint(f));
  const preferred = [`${singular(target)}_id`, ...(target === "profiles" ? ["user_id", "id"] : []), ...(target === "sub_communities" ? ["community_id"] : [])];
  const pick = <T extends { column: string }>(list: T[]) => list.find((f) => preferred.includes(f.column)) ?? list[0];
  if (toOne.length) {
    const f = pick(toOne);
    return { table: target, rel: { kind: "one", fkCol: f.column, refTable: target, refCol: f.refColumn } };
  }
  if (toMany.length) {
    const back = [`${singular(source)}_id`, ...(source === "profiles" ? ["user_id"] : []), ...(source === "sub_communities" ? ["community_id"] : [])];
    const f = toMany.find((x) => back.includes(x.column)) ?? toMany[0];
    return { table: target, rel: { kind: "many", table: target, fkCol: f.column, refCol: f.refColumn } };
  }
  return null;
}

type Embed = { key: string; target: string; hint?: string; inner: boolean; body: string };
const EMBED = /^(?:([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*)?([a-zA-Z_][a-zA-Z0-9_]*)((?:![a-zA-Z_][a-zA-Z0-9_]*)*)\s*\(([\s\S]*)\)$/;

function parseEmbed(part: string): Embed | null {
  const m = part.match(EMBED);
  if (!m) return null;
  const bangs = (m[3] ?? "").split("!").filter(Boolean);
  return {
    key: m[1] ?? m[2],
    target: m[2],
    hint: bangs.find((b) => b !== "inner" && b !== "left"),
    inner: bangs.includes("inner"),
    body: m[4],
  };
}

type EmbedOpts = { filters: Map<string, Filter[]>; orders: Map<string, Order[]>; limits: Record<string, number> };
type Built = { list: string[]; innerConds: string[] };

/** Build the select list for `table` (aliased `alias`), including embedded resources. */
function buildSelect(ctx: Ctx, table: string, alias: string, select: string, path: string, opts: EmbedOpts): Built {
  const list: string[] = [];
  const innerConds: string[] = [];
  const parts = splitTop(select.replace(/\s+/g, " ").trim() || "*");
  for (const part of parts) {
    const embed = parseEmbed(part);
    if (embed) {
      const key = path ? `${path}.${embed.key}` : embed.key;
      const r = resolveRelation(ctx, table, embed.target, embed.hint);
      if (!r) {
        ctx.warnings.push(`embed ${table}->${embed.target}`);
        list.push(`NULL AS ${q(embed.key)}`);
        continue;
      }
      const b = nextAlias(ctx);
      const join = r.rel.kind === "one"
        ? `${b}.${q(r.rel.refCol)} = ${alias}.${q(r.rel.fkCol)}`
        : `${b}.${q(r.rel.fkCol)} = ${alias}.${q(r.rel.refCol)}`;
      const where = [join, ...(opts.filters.get(key) ?? []).map((f) => filterSql(ctx, r.table, b, f))];
      // Only "count" requested: [{ count: n }] like PostgREST.
      if (embed.body.trim() === "count") {
        list.push(`json_build_array(json_build_object('count', (SELECT count(*) FROM ${q(r.table)} ${b} WHERE ${where.join(" AND ")}))) AS ${q(embed.key)}`);
        continue;
      }
      columns(ctx, r.table);
      const inner = buildSelect(ctx, r.table, b, embed.body, key, opts);
      where.push(...inner.innerConds);
      const sub = `SELECT ${inner.list.join(", ")} FROM ${q(r.table)} ${b} WHERE ${where.join(" AND ")}`;
      if (r.rel.kind === "one") {
        list.push(`(SELECT row_to_json(x) FROM (${sub} LIMIT 1) x) AS ${q(embed.key)}`);
        if (embed.inner) innerConds.push(`EXISTS (SELECT 1 FROM ${q(r.table)} ${b} WHERE ${where.join(" AND ")})`);
      } else {
        const ord = (opts.orders.get(key) ?? []).map((o) => orderSql(ctx, r.table, b, o)).filter(Boolean);
        const lim = opts.limits[key] ? ` LIMIT ${Math.max(0, Math.floor(opts.limits[key]))}` : "";
        list.push(`(SELECT coalesce(json_agg(x), '[]'::json) FROM (${sub}${ord.length ? ` ORDER BY ${ord.join(", ")}` : ""}${lim}) x) AS ${q(embed.key)}`);
        if (embed.inner) innerConds.push(`EXISTS (SELECT 1 FROM ${q(r.table)} ${b} WHERE ${where.join(" AND ")})`);
      }
      continue;
    }
    if (part === "*") {
      for (const name of columns(ctx, table).keys()) list.push(`${colExpr(ctx, table, alias, name)} AS ${q(name)}`);
      continue;
    }
    // [alias:]column[->path][::cast]
    const m = part.match(/^(?:([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*)?([a-zA-Z_][a-zA-Z0-9_]*(?:->>?[a-zA-Z0-9_]+)*)(?:::([a-z_ ]+))?$/);
    if (!m) throw new GatewayError(`invalid select item "${part}"`);
    const [, label, col, cast] = m;
    const name = label ?? col.split(/->>?/).pop()!;
    const expr = colExpr(ctx, table, alias, col);
    const castSql = cast && /^(text|integer|int|bigint|numeric|float|boolean|date|timestamptz|json|jsonb)$/.test(cast) ? `::${cast}` : "";
    list.push(`${expr ?? "NULL"}${castSql} AS ${q(name)}`);
  }
  return { list: list.length ? list : [`${alias}.*`], innerConds };
}

// ── filters ─────────────────────────────────────────────────────────────────────
function parseList(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  return String(v).replace(/^\(|\)$/g, "").split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
}

function filterSql(ctx: Ctx, table: string, alias: string, f: Filter): string {
  const expr = colExpr(ctx, table, alias, f.col);
  if (expr === null) return "false";
  const col = ctx.meta.tables.get(table)!.get(f.col.split(/->/)[0])!;
  const isJsonPath = f.col.includes("->");
  const textual = isJsonPath && f.col.includes("->>");
  const arrType = col.udt.startsWith("_") ? col.udt.slice(1) : col.udt;
  let sql: string;
  const v = f.value;
  switch (f.op) {
    case "eq": sql = `${expr} = ${bind(ctx, v)}`; break;
    case "neq": sql = `${expr} <> ${bind(ctx, v)}`; break;
    case "gt": sql = `${expr} > ${bind(ctx, v)}`; break;
    case "gte": sql = `${expr} >= ${bind(ctx, v)}`; break;
    case "lt": sql = `${expr} < ${bind(ctx, v)}`; break;
    case "lte": sql = `${expr} <= ${bind(ctx, v)}`; break;
    case "like": sql = `${expr}::text LIKE ${bind(ctx, String(v).replace(/\*/g, "%"))}`; break;
    case "ilike": sql = `${expr}::text ILIKE ${bind(ctx, String(v).replace(/\*/g, "%"))}`; break;
    case "is": {
      const s = String(v).toLowerCase();
      sql = v === null || s === "null" ? `${expr} IS NULL` : s === "true" ? `${expr} IS TRUE` : s === "false" ? `${expr} IS FALSE` : `${expr} IS NOT DISTINCT FROM ${bind(ctx, v)}`;
      break;
    }
    case "in": {
      const list = parseList(v);
      if (!list.length) { sql = "false"; break; }
      sql = isJsonPath || !IDENT.test(arrType)
        ? `${expr}::text = ANY(${bind(ctx, list.map(String))}::text[])`
        : `${expr} = ANY(${bind(ctx, list)}::${q(arrType)}[])`;
      break;
    }
    case "cs": case "contains":
      sql = col.udt === "jsonb" || col.udt === "json"
        ? `${expr}::jsonb @> ${bind(ctx, typeof v === "string" ? v : JSON.stringify(v))}::jsonb`
        : `${expr} @> ${bind(ctx, parseList(v))}`;
      break;
    case "cd": case "containedBy":
      sql = col.udt === "jsonb" ? `${expr} <@ ${bind(ctx, JSON.stringify(v))}::jsonb` : `${expr} <@ ${bind(ctx, parseList(v))}`;
      break;
    case "ov": case "overlaps": sql = `${expr} && ${bind(ctx, parseList(v))}`; break;
    case "fts": case "plfts": case "wfts": case "phfts":
      sql = `to_tsvector('simple', ${expr}::text) @@ plainto_tsquery('simple', ${bind(ctx, String(v))})`;
      break;
    default:
      throw new GatewayError(`unsupported filter "${f.op}"`);
  }
  if (textual && !["like", "ilike", "is", "in"].includes(f.op)) {
    // ->> yields text; compare as text.
    sql = sql.replace(/= (\$\d+)$/, "= $1::text");
  }
  return f.negate ? `NOT (${sql})` : sql;
}

/** PostgREST logic-tree string: "a.eq.1,b.ilike.*x*,and(c.gt.2,d.is.null)". */
function orSql(ctx: Ctx, table: string, alias: string, expr: string, joiner: "OR" | "AND" = "OR"): string {
  const parts = splitTop(expr).map((p) => {
    const nested = p.match(/^(not\.)?(and|or)\(([\s\S]*)\)$/);
    if (nested) {
      const inner = orSql(ctx, table, alias, nested[3], nested[2] === "and" ? "AND" : "OR");
      return nested[1] ? `NOT ${inner}` : inner;
    }
    const m = p.match(/^([a-zA-Z_][a-zA-Z0-9_]*(?:->>?[a-zA-Z0-9_]+)*)\.(not\.)?([a-z]+)\.([\s\S]*)$/);
    if (!m) throw new GatewayError(`invalid logic tree "${p}"`);
    let value: unknown = m[4];
    if (m[3] === "in") value = parseList(m[4]);
    else if (m[4] === "null") value = null;
    else value = String(value).replace(/^"|"$/g, "");
    return filterSql(ctx, table, alias, { col: m[1], op: m[3], value, negate: !!m[2] });
  });
  return parts.length ? `(${parts.join(` ${joiner} `)})` : "true";
}

function orderSql(ctx: Ctx, table: string, alias: string, o: Order): string | null {
  const expr = colExpr(ctx, table, alias, o.col);
  if (!expr) return null;
  const asc = o.ascending !== false;
  const nulls = o.nullsFirst ?? !asc; // Postgres default: NULLS LAST for ASC, FIRST for DESC
  return `${expr} ${asc ? "ASC" : "DESC"} NULLS ${nulls ? "FIRST" : "LAST"}`;
}

// ── writes ──────────────────────────────────────────────────────────────────────
function valueParam(ctx: Ctx, table: string, col: string, v: unknown): string {
  const c = ctx.meta.tables.get(table)!.get(col)!;
  if (v === undefined) return "DEFAULT";
  if (c.udt === "json" || c.udt === "jsonb") return `${bind(ctx, v === null ? null : JSON.stringify(v))}::${c.udt}`;
  if (v !== null && typeof v === "object" && !Array.isArray(v)) return bind(ctx, JSON.stringify(v));
  return bind(ctx, v);
}

function writableKeys(ctx: Ctx, table: string, rows: Record<string, unknown>[]): string[] {
  const cols = columns(ctx, table);
  const keys = new Set<string>();
  for (const r of rows) for (const [k, v] of Object.entries(r)) {
    if (typeof v === "function") continue;
    if (!IDENT.test(k)) throw new GatewayError(`invalid column "${k}"`);
    if (cols.has(k)) keys.add(k);
    else ctx.warnings.push(`${table}.${k} (write)`);
  }
  return [...keys];
}

// ── main ────────────────────────────────────────────────────────────────────────
export async function runPlan(client: PoolClient, plan: Plan, caller: Caller): Promise<DbResult> {
  const meta = await loadMeta();
  const ctx: Ctx = { meta, params: [], aliasN: 1, caller, warnings: [] };
  const table = plan.table;
  if (!IDENT.test(table)) throw new GatewayError("invalid table");
  columns(ctx, table);

  const embedFilters = new Map<string, Filter[]>();
  const embedOrders = new Map<string, Order[]>();
  const where: string[] = [];
  const t0 = "t0";
  for (const f of plan.filters ?? []) {
    if ("or" in f) {
      if (f.table) continue; // referencedTable or-filters: rarely used, ignored
      where.push(orSql(ctx, table, t0, f.or));
      continue;
    }
    // "embed.column" filters apply inside that embed.
    const dot = f.col.lastIndexOf(".");
    if (dot > 0 && !f.col.includes("->")) {
      const key = f.col.slice(0, dot);
      embedFilters.set(key, [...(embedFilters.get(key) ?? []), { ...f, col: f.col.slice(dot + 1) }]);
      continue;
    }
    where.push(filterSql(ctx, table, t0, f));
  }
  const orders: string[] = [];
  for (const o of plan.order ?? []) {
    if (o.table) { embedOrders.set(o.table, [...(embedOrders.get(o.table) ?? []), o]); continue; }
    const s = orderSql(ctx, table, t0, o);
    if (s) orders.push(s);
  }
  const opts: EmbedOpts = { filters: embedFilters, orders: embedOrders, limits: plan.embedLimits ?? {} };

  const wantRows = plan.op === "select" ? !plan.head : !!plan.returning;
  const built = wantRows || plan.op === "select" ? buildSelect(ctx, table, t0, plan.select ?? "*", "", opts) : { list: [], innerConds: [] };
  where.push(...built.innerConds);
  const whereSql = where.length ? ` WHERE ${where.join(" AND ")}` : "";

  let rowsSql: string | null = null;
  let countSql: string | null = null;

  if (plan.op === "select") {
    const lim = plan.limit != null ? ` LIMIT ${Math.max(0, Math.floor(plan.limit))}` : "";
    const off = plan.offset ? ` OFFSET ${Math.max(0, Math.floor(plan.offset))}` : "";
    if (!plan.head) {
      rowsSql = `SELECT coalesce(json_agg(r), '[]'::json) AS rows FROM (SELECT ${built.list.join(", ")} FROM ${q(table)} ${t0}${whereSql}${orders.length ? ` ORDER BY ${orders.join(", ")}` : ""}${lim}${off}) r`;
    }
    if (plan.count) countSql = `SELECT count(*)::int AS n FROM ${q(table)} ${t0}${whereSql}`;
  } else {
    let mutation: string;
    if (plan.op === "insert" || plan.op === "upsert") {
      const rows = (Array.isArray(plan.values) ? plan.values : [plan.values]).filter(Boolean) as Record<string, unknown>[];
      if (!rows.length) return { data: plan.returning ? [] : null, error: null, count: null, status: 201 };
      const keys = writableKeys(ctx, table, rows);
      const values = rows.map((r) => `(${keys.map((k) => valueParam(ctx, table, k, r[k])).join(", ")})`);
      mutation = keys.length
        ? `INSERT INTO ${q(table)} (${keys.map(q).join(", ")}) VALUES ${values.join(", ")}`
        : `INSERT INTO ${q(table)} DEFAULT VALUES`;
      if (plan.op === "upsert") {
        const conflict = (plan.onConflict ? plan.onConflict.split(",").map((s) => s.trim()) : meta.primaryKeys.get(table) ?? ["id"]);
        for (const c of conflict) if (!IDENT.test(c) || !columns(ctx, table).has(c)) throw new GatewayError(`invalid onConflict column "${c}"`);
        const updates = keys.filter((k) => !conflict.includes(k));
        mutation += plan.ignoreDuplicates || !updates.length
          ? ` ON CONFLICT (${conflict.map(q).join(", ")}) DO NOTHING`
          : ` ON CONFLICT (${conflict.map(q).join(", ")}) DO UPDATE SET ${updates.map((k) => `${q(k)} = EXCLUDED.${q(k)}`).join(", ")}`;
      }
    } else if (plan.op === "update") {
      if (!where.length) throw new GatewayError("UPDATE requires a WHERE clause", "21000");
      const patch = (plan.values ?? {}) as Record<string, unknown>;
      const keys = writableKeys(ctx, table, [patch]);
      if (columns(ctx, table).has("updated_at") && !keys.includes("updated_at")) {
        patch.updated_at = new Date().toISOString();
        keys.push("updated_at");
      }
      if (!keys.length) return { data: plan.returning ? [] : null, error: null, count: null, status: 204 };
      mutation = `UPDATE ${q(table)} ${t0} SET ${keys.map((k) => `${q(k)} = ${valueParam(ctx, table, k, patch[k])}`).join(", ")}${whereSql}`;
    } else {
      if (!where.length) throw new GatewayError("DELETE requires a WHERE clause", "21000");
      mutation = `DELETE FROM ${q(table)} ${t0}${whereSql}`;
    }
    rowsSql = `WITH m AS (${mutation} RETURNING *) SELECT coalesce(json_agg(r), '[]'::json) AS rows FROM (SELECT ${built.list.length ? built.list.join(", ") : "1 AS x"} FROM m ${t0}) r`;
  }

  if (ctx.warnings.length && process.env.NODE_ENV !== "production") {
    console.warn(`[db] unknown in ${plan.op} ${table}: ${[...new Set(ctx.warnings)].join(", ")}`);
  }

  let count: number | null = null;
  if (countSql) count = (await client.query<{ n: number }>(countSql, ctx.params)).rows[0].n;
  let data: unknown = null;
  if (rowsSql) {
    const rows = (await client.query<{ rows: unknown[] }>(rowsSql, ctx.params)).rows[0].rows;
    if (plan.op !== "select" && !plan.returning) {
      return { data: null, error: null, count: plan.count ? rows.length : null, status: plan.op === "insert" ? 201 : 204 };
    }
    data = rows;
    if (plan.single) {
      if (rows.length === 1) data = rows[0];
      else if (rows.length === 0 && plan.single === "maybe") data = null;
      else {
        return {
          data: null, count: null, status: 406,
          error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${rows.length} rows`, hint: null },
        };
      }
    }
  }
  return { data, error: null, count, status: plan.op === "insert" ? 201 : 200 };
}

// ── functions ───────────────────────────────────────────────────────────────────
export async function runRpc(client: PoolClient, name: string, args: Record<string, unknown>): Promise<DbResult> {
  const meta = await loadMeta();
  if (!IDENT.test(name)) throw new GatewayError("invalid function");
  const given = Object.keys(args ?? {}).filter((k) => args[k] !== undefined);
  const fn = (meta.functions.get(name) ?? []).find((f) =>
    given.every((k) => f.args.some((a) => a.name === k)) && f.args.every((a) => a.hasDefault || given.includes(a.name)));
  if (!fn) throw new GatewayError(`Could not find the function public.${name}(${given.join(", ")})`, "PGRST202", 404);
  const params: unknown[] = [];
  const argSql = fn.args.filter((a) => given.includes(a.name)).map((a) => {
    let v = args[a.name];
    if ((a.type === "jsonb" || a.type === "json") && v !== null) v = JSON.stringify(v);
    params.push(v);
    return `${q(a.name)} => $${params.length}::${a.type}`;
  });
  const call = `${q(name)}(${argSql.join(", ")})`;
  let data: unknown;
  if (fn.returnType === "void") {
    await client.query(`SELECT ${call}`, params);
    data = null;
  } else if (fn.returnsSet) {
    data = (await client.query<{ v: unknown }>(`SELECT coalesce(json_agg(x), '[]'::json) AS v FROM ${call} x`, params)).rows[0].v;
  } else {
    data = (await client.query<{ v: unknown }>(`SELECT to_json(${call}) AS v`, params)).rows[0].v;
  }
  return { data, error: null, count: null, status: 200 };
}

/** Run inside a transaction with the caller's role and user id set for row-level security. */
export async function asCaller(client: PoolClient, caller: Caller) {
  await client.query("SET LOCAL statement_timeout = '8s'");
  await client.query("SET LOCAL TIME ZONE 'UTC'");
  if (caller.kind === "user") {
    await client.query("SET LOCAL ROLE celeray_authenticated");
    await client.query("SELECT set_config('request.user_id', $1, true)", [caller.userId]);
  } else if (caller.kind === "anon") {
    await client.query("SET LOCAL ROLE celeray_anon");
  }
}

export function toDbError(err: unknown): DbError & { status: number } {
  if (err instanceof GatewayError) return { message: err.message, code: err.code, details: null, hint: null, status: err.status };
  const e = err as { message?: string; code?: string; detail?: string; hint?: string };
  const status = e.code === "42501" ? 403 : e.code === "23505" ? 409 : e.code?.startsWith("22") || e.code?.startsWith("23") ? 400 : 500;
  return { message: e.message ?? "Database error", code: e.code, details: e.detail ?? null, hint: e.hint ?? null, status };
}
