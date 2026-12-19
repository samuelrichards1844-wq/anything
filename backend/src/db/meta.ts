// Schema metadata the query gateway needs: tables, columns, primary keys, foreign keys
// and functions in the public schema. Loaded once per process.
import { query } from "../lib/db";

export type Column = { name: string; type: string; udt: string };
export type ForeignKey = { name: string; table: string; column: string; refTable: string; refColumn: string };
export type Fn = {
  name: string;
  args: { name: string; type: string; hasDefault: boolean }[];
  returnsSet: boolean;
  returnType: string;
};
export type Meta = {
  tables: Map<string, Map<string, Column>>;
  primaryKeys: Map<string, string[]>;
  foreignKeys: ForeignKey[];
  functions: Map<string, Fn[]>;
};

let cached: Promise<Meta> | undefined;

export function loadMeta(): Promise<Meta> {
  cached ??= readMeta().catch((err) => {
    cached = undefined;
    throw err;
  });
  return cached;
}

/** Drop the cache (after migrations in tests). */
export function resetMeta() {
  cached = undefined;
}

async function readMeta(): Promise<Meta> {
  const [cols, pks, fks, fns] = await Promise.all([
    query<{ table_name: string; column_name: string; data_type: string; udt_name: string }>(
      `SELECT table_name, column_name, data_type, udt_name FROM information_schema.columns
        WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`,
    ),
    query<{ table_name: string; cols: string[] }>(
      `SELECT c.relname AS table_name, array_agg(a.attname ORDER BY k.ord) AS cols
         FROM pg_index i
         JOIN pg_class c ON c.oid = i.indrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
         CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
        WHERE i.indisprimary GROUP BY c.relname`,
    ),
    query<{ name: string; table: string; column: string; ref_table: string; ref_column: string }>(
      `SELECT con.conname AS name, src.relname AS table, sa.attname AS column,
              dst.relname AS ref_table, da.attname AS ref_column
         FROM pg_constraint con
         JOIN pg_class src ON src.oid = con.conrelid
         JOIN pg_namespace n ON n.oid = src.relnamespace AND n.nspname = 'public'
         JOIN pg_class dst ON dst.oid = con.confrelid
         JOIN pg_attribute sa ON sa.attrelid = con.conrelid AND sa.attnum = con.conkey[1]
         JOIN pg_attribute da ON da.attrelid = con.confrelid AND da.attnum = con.confkey[1]
        WHERE con.contype = 'f' AND array_length(con.conkey, 1) = 1`,
    ),
    query<{ name: string; arg_names: string[] | null; arg_types: string[]; arg_modes: string[] | null; n_defaults: number; returns_set: boolean; return_type: string }>(
      `SELECT p.proname AS name, p.proargnames AS arg_names,
              ARRAY(SELECT format_type(t, NULL) FROM unnest(p.proargtypes) AS t) AS arg_types,
              p.proargmodes::text[] AS arg_modes, p.pronargdefaults AS n_defaults,
              p.proretset AS returns_set, format_type(p.prorettype, NULL) AS return_type
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
        WHERE p.prokind = 'f'`,
    ),
  ]);

  const tables = new Map<string, Map<string, Column>>();
  for (const c of cols.rows) {
    if (!tables.has(c.table_name)) tables.set(c.table_name, new Map());
    tables.get(c.table_name)!.set(c.column_name, { name: c.column_name, type: c.data_type, udt: c.udt_name });
  }
  const primaryKeys = new Map(pks.rows.map((r) => [r.table_name, r.cols]));
  const foreignKeys = fks.rows.map((r) => ({ name: r.name, table: r.table, column: r.column, refTable: r.ref_table, refColumn: r.ref_column }));

  const functions = new Map<string, Fn[]>();
  for (const f of fns.rows) {
    // Input arguments only (modes i / b / v; null modes means all inputs).
    const names = f.arg_names ?? [];
    const inputNames = f.arg_modes ? names.filter((_, i) => ["i", "b", "v"].includes(f.arg_modes![i])) : names;
    const args = f.arg_types.map((type, i) => ({
      name: inputNames[i] ?? `$${i + 1}`,
      type,
      hasDefault: i >= f.arg_types.length - f.n_defaults,
    }));
    const list = functions.get(f.name) ?? [];
    list.push({ name: f.name, args, returnsSet: f.returns_set, returnType: f.return_type });
    functions.set(f.name, list);
  }
  return { tables, primaryKeys, foreignKeys, functions };
}
