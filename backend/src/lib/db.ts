import { Pool, types, type PoolClient, type QueryResultRow } from "pg";
import { config } from "./config";

// DATE columns stay "YYYY-MM-DD" strings: as JS Dates they shift a day in UTC+1 (Lagos).
types.setTypeParser(types.builtins.DATE, (v) => v);

let pool: Pool | undefined;

function getPool(): Pool {
  if (!pool) {
    const url = config.databaseUrl;
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    pool = new Pool({
      connectionString: url,
      // Serverless functions keep few connections; Neon's pooled URL handles fan-out.
      max: process.env.VERCEL ? 3 : 10,
      idleTimeoutMillis: 10_000,
      ssl: local ? undefined : { rejectUnauthorized: true },
    });
  }
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
  return getPool().query<T>(text, params);
}

export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await pool?.end();
  pool = undefined;
}
