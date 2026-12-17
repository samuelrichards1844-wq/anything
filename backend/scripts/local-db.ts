// Local Postgres 17 for development (no install needed). Data lives in backend/.local-pg.
// Use with: DATABASE_URL=postgres://celeray:celeray@localhost:5439/celeray
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dir, "..", ".local-pg");
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "celeray",
  password: "celeray",
  port: 5439,
  persistent: true,
});

const fresh = !existsSync(join(dir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("celeray");
console.log("Local Postgres ready: postgres://celeray:celeray@localhost:5439/celeray (Ctrl+C to stop)");

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
