// Server components and API routes act as whoever holds the session cookie (backend/ checks it).
import { createServerDbClient } from "@/lib/db/server";

export async function createServerSupabaseClient() {
  return createServerDbClient();
}
