// Chainable query builder with the call shape the pages already use
// (from().select().eq().order().single() ...). It records a plan and sends it to the
// backend's /db/query, which turns it into SQL under the caller's access rules.

export type DbError = { message: string; code?: string; details?: string | null; hint?: string | null };
// Same shape as the old untyped client: lists are any[], single rows are any.
export type Result<T = any[]> =
  | { data: T; error: null; count: number | null; status: number }
  | { data: null; error: DbError; count: number | null; status: number };

type Row = Record<string, any>;
type Filter = { col: string; op: string; value: unknown; negate?: boolean } | { or: string; table?: string };

export type Transport = (path: string, body: unknown) => Promise<Result<any>>;

export class DbQuery<T = any[]> implements PromiseLike<Result<T>> {
  private plan: {
    table: string;
    op: "select" | "insert" | "update" | "upsert" | "delete";
    select: string | null;
    returning: boolean;
    filters: Filter[];
    order: { col: string; ascending?: boolean; nullsFirst?: boolean; table?: string }[];
    limit: number | null;
    offset: number | null;
    embedLimits: Record<string, number>;
    single: "single" | "maybe" | null;
    count: string | null;
    head: boolean;
    values: Row | Row[] | null;
    onConflict: string | null;
    ignoreDuplicates: boolean;
  };
  private throwErrors = false;

  constructor(private send: Transport, table: string) {
    this.plan = {
      table, op: "select", select: "*", returning: false, filters: [], order: [], limit: null, offset: null,
      embedLimits: {}, single: null, count: null, head: false, values: null, onConflict: null, ignoreDuplicates: false,
    };
  }

  select(cols = "*", opts: { count?: string; head?: boolean } = {}) {
    this.plan.select = cols;
    if (this.plan.op === "select") {
      this.plan.count = opts.count ?? null;
      this.plan.head = !!opts.head;
    } else {
      this.plan.returning = true;
    }
    return this;
  }
  insert(rows: Row | Row[], opts: { count?: string } = {}) {
    this.plan.op = "insert"; this.plan.values = rows; this.plan.count = opts.count ?? null; return this;
  }
  upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.plan.op = "upsert"; this.plan.values = rows;
    this.plan.onConflict = opts.onConflict ?? null; this.plan.ignoreDuplicates = !!opts.ignoreDuplicates;
    return this;
  }
  update(patch: Row, opts: { count?: string } = {}) { this.plan.op = "update"; this.plan.values = patch; this.plan.count = opts.count ?? null; return this; }
  delete(opts: { count?: string } = {}) { this.plan.op = "delete"; this.plan.count = opts.count ?? null; return this; }

  private f(col: string, op: string, value: unknown, negate = false) {
    this.plan.filters.push({ col, op, value: value instanceof Date ? value.toISOString() : value, negate });
    return this;
  }
  eq(c: string, v: any) { return this.f(c, "eq", v); }
  neq(c: string, v: any) { return this.f(c, "neq", v); }
  gt(c: string, v: any) { return this.f(c, "gt", v); }
  gte(c: string, v: any) { return this.f(c, "gte", v); }
  lt(c: string, v: any) { return this.f(c, "lt", v); }
  lte(c: string, v: any) { return this.f(c, "lte", v); }
  like(c: string, v: any) { return this.f(c, "like", v); }
  ilike(c: string, v: any) { return this.f(c, "ilike", v); }
  is(c: string, v: any) { return this.f(c, "is", v); }
  in(c: string, v: readonly any[]) { return this.f(c, "in", [...v]); }
  contains(c: string, v: any) { return this.f(c, "cs", v); }
  containedBy(c: string, v: any) { return this.f(c, "cd", v); }
  overlaps(c: string, v: any) { return this.f(c, "ov", v); }
  textSearch(c: string, v: any) { return this.f(c, "fts", v); }
  match(obj: Row) {
    if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) this.eq(k, v);
    return this;
  }
  not(c: string, op: string, v: any) { return this.f(c, op, v === "null" ? null : v, true); }
  or(expr: string, opts: { foreignTable?: string; referencedTable?: string } = {}) {
    this.plan.filters.push({ or: expr, table: opts.referencedTable ?? opts.foreignTable });
    return this;
  }
  filter(c: string, op: string, v: any) {
    if (op.startsWith("not.")) return this.not(c, op.slice(4), v);
    return this.f(c, op, v);
  }
  order(col: string, opts: { ascending?: boolean; nullsFirst?: boolean; foreignTable?: string; referencedTable?: string } = {}) {
    this.plan.order.push({ col, ascending: opts.ascending, nullsFirst: opts.nullsFirst, table: opts.referencedTable ?? opts.foreignTable });
    return this;
  }
  limit(n: number, opts: { foreignTable?: string; referencedTable?: string } = {}) {
    const t = opts.referencedTable ?? opts.foreignTable;
    if (t) this.plan.embedLimits[t] = n;
    else this.plan.limit = n;
    return this;
  }
  range(from: number, to: number) { this.plan.offset = from; this.plan.limit = to - from + 1; return this; }
  single(): DbQuery<any> { this.plan.single = "single"; return this as DbQuery<any>; }
  maybeSingle(): DbQuery<any> { this.plan.single = "maybe"; return this as DbQuery<any>; }
  returns<U = T>(): DbQuery<U> { return this as unknown as DbQuery<U>; }
  abortSignal(_s?: AbortSignal) { return this; }
  throwOnError() { this.throwErrors = true; return this; }

  then<A = Result<T>, B = never>(onOk?: ((v: Result<T>) => A | PromiseLike<A>) | null, onErr?: ((e: any) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    const run = this.send("/db/query", this.plan).then((r) => {
      if (this.throwErrors && r.error) throw Object.assign(new Error(r.error.message), r.error);
      return r as Result<T>;
    });
    return run.then(onOk, onErr);
  }
}

/** A database-function call; chainable like the old client (.single(), .maybeSingle()). */
export class DbRpcCall implements PromiseLike<Result<any>> {
  private one: "single" | "maybe" | null = null;
  constructor(private send: Transport, private name: string, private args: Record<string, any>) {}
  select(_cols?: string) { return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }
  // Some old callers chain .match(() => null) as a catch; filters on results are not supported.
  match(_obj?: unknown) { return this; }
  eq(_c: string, _v: any) { return this; }
  limit(_n: number) { return this; }
  throwOnError() { return this; }
  then<A = Result<any>, B = never>(onOk?: ((v: Result<any>) => A | PromiseLike<A>) | null, onErr?: ((e: any) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    const run = this.send(`/db/rpc/${encodeURIComponent(this.name)}`, { args: this.args }).then((r) => {
      if (this.one && Array.isArray(r.data)) {
        if (r.data.length === 1) return { ...r, data: r.data[0] };
        if (r.data.length === 0 && this.one === "maybe") return { ...r, data: null };
      }
      return r;
    });
    return run.then(onOk, onErr);
  }
}
