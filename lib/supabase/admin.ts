// Admin access for server routes and cron jobs: the backend's service key (SERVICE_KEY).
// Never import this from a client component.
import { makeClient, makeTransport, type DbClient } from "@/lib/db/client";

let client: DbClient | null = null;

export function adminClient(): DbClient {
  if (!client) client = makeClient(makeTransport({ kind: "service" }), async () => null, "service");
  return client;
}
