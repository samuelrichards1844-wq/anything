// In-memory query builder with the same chainable shape the pages already use
// (from().select().eq().order().single() ...). It stands in for the old database client
// until each feature moves to the new backend.

type Row = Record<string, any>;
type DemoError = { message: string; code?: string };
// Same shape as the old untyped client: lists are any[], single rows are any.
export type Result<T = any[]> =
  | { data: T; error: null; count: number | null; status: number }
  | { data: null; error: DemoError; count: number | null; status: number };
type Pred = (row: Row) => boolean;

const get = (row: Row, path: string) =>
  path.split(".").reduce<any>((v, k) => (v == null ? undefined : v[k]), row);

const same = (a: any, b: any) => a != null && b != null && String(a) === String(b);

function likeToRegex(pattern: string, insensitive: boolean) {
  const escaped = String(pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[%*]/g, ".*");
  return new RegExp(`^${escaped}$`, insensitive ? "is" : "s");
}

function makePred(col: string, op: string, value: any): Pred {
  switch (op) {
    case "eq": return (r) => same(get(r, col), value);
    case "neq": return (r) => !same(get(r, col), value);
    case "gt": return (r) => get(r, col) != null && get(r, col) > value;
    case "gte": return (r) => get(r, col) != null && get(r, col) >= value;
    case "lt": return (r) => get(r, col) != null && get(r, col) < value;
    case "lte": return (r) => get(r, col) != null && get(r, col) <= value;
    case "like": return (r) => likeToRegex(value, false).test(String(get(r, col) ?? ""));
    case "ilike": return (r) => likeToRegex(value, true).test(String(get(r, col) ?? ""));
    case "is": return (r) => {
      const v = get(r, col);
      return value === null || value === "null" ? v == null : String(v) === String(value);
    };
    case "in": {
      const list: any[] = Array.isArray(value)
        ? value
        : String(value).replace(/^\(|\)$/g, "").split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
      return (r) => list.some((x) => same(get(r, col), x));
    }
    case "cs":
    case "contains": return (r) => {
      const v = get(r, col);
      if (Array.isArray(v)) return (Array.isArray(value) ? value : [value]).every((x) => v.includes(x));
      if (v && typeof v === "object") return Object.entries(value ?? {}).every(([k, x]) => same(v[k], x));
      return false;
    };
    case "fts":
    case "plfts":
    case "wfts": return (r) => String(get(r, col) ?? "").toLowerCase().includes(String(value).toLowerCase());
    default: return () => true;
  }
}

/** Parses the PostgREST `or` string, e.g. "a.eq.1,b.ilike.%x%,and(c.gt.2,d.is.null)". */
function parseOr(expr: string): Pred {
  const parts = splitTop(expr);
  const preds = parts.map((p): Pred => {
    const andMatch = p.match(/^and\((.*)\)$/);
    if (andMatch) {
      const inner = splitTop(andMatch[1]).map((x) => parseOr(x));
      return (r) => inner.every((f) => f(r));
    }
    const m = p.match(/^([^.]+(?:\.[^.]+)*?)\.(not\.)?(eq|neq|gt|gte|lt|lte|like|ilike|is|in|cs)\.(.*)$/);
    if (!m) return () => true;
    let value: any = m[4];
    if (value === "null") value = null;
    const pred = makePred(m[1], m[3], value);
    return m[2] ? (r) => !pred(r) : pred;
  });
  return (r) => preds.some((f) => f(r));
}

/** Split on commas that are not inside parentheses. */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

type Embed = { key: string; target: string; hint?: string; inner: string };

function parseEmbeds(select: string): Embed[] {
  return splitTop(select)
    .map((part) => part.match(/^(?:([a-zA-Z_]+)\s*:\s*)?([a-zA-Z_]+)(?:!([a-zA-Z_]+))?\s*\(([\s\S]*)\)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ key: m[1] ?? m[2], target: m[2], hint: m[3], inner: m[4] }));
}

const singular = (t: string) => (t.endsWith("ies") ? t.slice(0, -3) + "y" : t.replace(/s$/, ""));

export class DemoStore {
  constructor(public tables: Record<string, Row[]>) {}

  table(name: string): Row[] {
    return (this.tables[name] ??= []);
  }

  /** Resolve embedded selects like `profiles!recipient_id(full_name)` or `sender:sender_id(full_name)`. */
  embed(source: string, rows: Row[], select: string): Row[] {
    const embeds = parseEmbeds(select);
    if (!embeds.length) return rows.map((r) => ({ ...r }));
    return rows.map((row) => {
      const out: Row = { ...row };
      for (const e of embeds) {
        if (out[e.key] !== undefined && typeof out[e.key] === "object") continue;
        out[e.key] = this.resolve(source, row, e);
      }
      return out;
    });
  }

  private resolve(source: string, row: Row, e: Embed): any {
    const isTable = e.target in this.tables;
    // alias:fk_column(...) -> the column points at a profile (all such columns in this app do).
    if (!isTable && row[e.target] !== undefined) {
      const targetTable = e.key in this.tables ? e.key : "profiles";
      const hit = this.table(targetTable).find((t) => same(t.id, row[e.target]));
      return hit ? this.embed(targetTable, [hit], e.inner)[0] : null;
    }
    const target = e.target;
    const hint = e.hint && e.hint !== "inner" && e.hint !== "left"
      ? e.hint.replace(new RegExp(`^${source}_`), "").replace(/_fkey$/, "")
      : undefined;
    const fkCandidates = hint ? [hint] : [`${singular(target)}_id`, ...(target === "profiles" ? ["user_id"] : []), ...(target === "sub_communities" ? ["community_id"] : [])];
    const fk = fkCandidates.find((c) => row[c] !== undefined);
    if (fk) {
      const hit = this.table(target).find((t) => same(t.id, row[fk]));
      return hit ? this.embed(target, [hit], e.inner)[0] : null;
    }
    // One-to-many: target rows pointing back at this row.
    const back = [`${singular(source)}_id`, ...(source === "profiles" ? ["user_id"] : []), ...(source === "sub_communities" ? ["community_id"] : [])];
    const children = this.table(target).filter((t) => back.some((c) => same(t[c], row.id)));
    if (e.inner.trim() === "count") return [{ count: children.length }];
    return this.embed(target, children, e.inner);
  }
}

type Op = "select" | "insert" | "update" | "upsert" | "delete";

export class DemoQuery<T = any[]> implements PromiseLike<Result<T>> {
  private op: Op = "select";
  private preds: Pred[] = [];
  private selectStr = "*";
  private returning = false;
  private countMode: string | null = null;
  private head = false;
  private orders: { col: string; asc: boolean; nullsFirst: boolean }[] = [];
  private lim: number | null = null;
  private offset = 0;
  private one: "single" | "maybe" | null = null;
  private payload: Row[] | Row | null = null;
  private onConflict = "id";

  constructor(private store: DemoStore, private tableName: string) {}

  select(cols = "*", opts: { count?: string; head?: boolean } = {}) {
    if (this.op === "select") {
      this.selectStr = cols;
      this.countMode = opts.count ?? null;
      this.head = !!opts.head;
    } else {
      this.returning = true;
      this.selectStr = cols;
    }
    return this;
  }
  insert(rows: Row | Row[]) { this.op = "insert"; this.payload = rows; return this; }
  upsert(rows: Row | Row[], opts: { onConflict?: string } = {}) { this.op = "upsert"; this.payload = rows; this.onConflict = opts.onConflict ?? "id"; return this; }
  update(patch: Row) { this.op = "update"; this.payload = patch; return this; }
  delete() { this.op = "delete"; return this; }

  eq(c: string, v: any) { this.preds.push(makePred(c, "eq", v)); return this; }
  neq(c: string, v: any) { this.preds.push(makePred(c, "neq", v)); return this; }
  gt(c: string, v: any) { this.preds.push(makePred(c, "gt", v)); return this; }
  gte(c: string, v: any) { this.preds.push(makePred(c, "gte", v)); return this; }
  lt(c: string, v: any) { this.preds.push(makePred(c, "lt", v)); return this; }
  lte(c: string, v: any) { this.preds.push(makePred(c, "lte", v)); return this; }
  like(c: string, v: any) { this.preds.push(makePred(c, "like", v)); return this; }
  ilike(c: string, v: any) { this.preds.push(makePred(c, "ilike", v)); return this; }
  is(c: string, v: any) { this.preds.push(makePred(c, "is", v)); return this; }
  in(c: string, v: any[]) { this.preds.push(makePred(c, "in", v)); return this; }
  contains(c: string, v: any) { this.preds.push(makePred(c, "contains", v)); return this; }
  textSearch(c: string, v: any) { this.preds.push(makePred(c, "fts", v)); return this; }
  match(obj: Row) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }
  not(c: string, op: string, v: any) {
    const p = makePred(c, op, v === "null" ? null : v);
    this.preds.push((r) => !p(r));
    return this;
  }
  or(expr: string, opts: { foreignTable?: string; referencedTable?: string } = {}) {
    if (!opts.foreignTable && !opts.referencedTable) this.preds.push(parseOr(expr));
    return this;
  }
  filter(c: string, op: string, v: any) {
    if (op.startsWith("not.")) return this.not(c, op.slice(4), v);
    this.preds.push(makePred(c, op, v));
    return this;
  }
  order(col: string, opts: { ascending?: boolean; nullsFirst?: boolean; foreignTable?: string; referencedTable?: string } = {}) {
    if (!opts.foreignTable && !opts.referencedTable) {
      this.orders.push({ col, asc: opts.ascending !== false, nullsFirst: !!opts.nullsFirst });
    }
    return this;
  }
  limit(n: number, opts: { foreignTable?: string; referencedTable?: string } = {}) {
    if (!opts.foreignTable && !opts.referencedTable) this.lim = n;
    return this;
  }
  range(from: number, to: number) { this.offset = from; this.lim = to - from + 1; return this; }
  single(): DemoQuery<any> { this.one = "single"; return this as DemoQuery<any>; }
  maybeSingle(): DemoQuery<any> { this.one = "maybe"; return this as DemoQuery<any>; }
  returns() { return this; }
  abortSignal() { return this; }
  throwOnError() { return this; }

  private matches(row: Row) { return this.preds.every((p) => p(row)); }

  private run(): Result<any> {
    const rows = this.store.table(this.tableName);
    let out: Row[] = [];

    if (this.op === "insert" || this.op === "upsert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).filter(Boolean) as Row[];
      for (const item of list) {
        const keys = this.onConflict.split(",").map((k) => k.trim());
        const existing = this.op === "upsert" ? rows.find((r) => keys.every((k) => item[k] !== undefined && same(r[k], item[k]))) : undefined;
        if (existing) {
          Object.assign(existing, item);
          out.push(existing);
        } else {
          const row = { id: globalThis.crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`, created_at: new Date().toISOString(), ...item };
          rows.push(row);
          out.push(row);
        }
      }
    } else if (this.op === "update") {
      out = rows.filter((r) => this.matches(r));
      for (const r of out) Object.assign(r, this.payload, { updated_at: new Date().toISOString() });
    } else if (this.op === "delete") {
      out = rows.filter((r) => this.matches(r));
      this.store.tables[this.tableName] = rows.filter((r) => !out.includes(r));
    } else {
      out = rows.filter((r) => this.matches(r));
    }

    if (this.op !== "select" && !this.returning) {
      return { data: null, error: null, count: null, status: this.op === "insert" ? 201 : 204 };
    }

    if (this.orders.length) {
      out = [...out].sort((a, b) => {
        for (const o of this.orders) {
          const av = get(a, o.col), bv = get(b, o.col);
          if (av == null && bv == null) continue;
          if (av == null) return o.nullsFirst ? -1 : 1;
          if (bv == null) return o.nullsFirst ? 1 : -1;
          if (av < bv) return o.asc ? -1 : 1;
          if (av > bv) return o.asc ? 1 : -1;
        }
        return 0;
      });
    }
    const count = out.length;
    if (this.offset || this.lim != null) out = out.slice(this.offset, this.lim != null ? this.offset + this.lim : undefined);
    if (this.head) return { data: null, error: null, count, status: 200 };

    const data = this.store.embed(this.tableName, out, this.selectStr);
    if (this.one) {
      if (data.length === 0) {
        return this.one === "single"
          ? { data: null, error: { message: "No rows found", code: "PGRST116" }, count: 0, status: 406 }
          : { data: null, error: null, count: 0, status: 200 };
      }
      return { data: data[0], error: null, count: 1, status: 200 };
    }
    return { data, error: null, count: this.countMode ? count : null, status: 200 };
  }

  then<A = Result<T>, B = never>(onOk?: ((v: Result<T>) => A | PromiseLike<A>) | null, onErr?: ((e: any) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    let result: Result<any>;
    try {
      result = this.run();
    } catch (err: any) {
      result = { data: null, error: { message: String(err?.message ?? err) }, count: null, status: 500 };
    }
    return Promise.resolve(result).then(onOk, onErr);
  }
}

/** Result of a database-function call; chainable like the old client (.single(), .maybeSingle(), .match()). */
export class DemoRpcCall implements PromiseLike<Result<any>> {
  constructor(private value: any) {}
  select() { return this; }
  single() { return this; }
  maybeSingle() { return this; }
  match(_obj: Record<string, any>) { return this; }
  eq(_c: string, _v: any) { return this; }
  limit(_n: number) { return this; }
  then<A = Result<any>, B = never>(onOk?: ((v: Result<any>) => A | PromiseLike<A>) | null, onErr?: ((e: any) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return Promise.resolve<Result<any>>({ data: this.value, error: null, count: null, status: 200 }).then(onOk, onErr);
  }
}
