import { createServerDbClient } from "@/lib/db/server";

export async function getAiCache(key: string): Promise<string | null> {
  const sb = await createServerDbClient();
  const { data } = await sb
    .from("ai_cache")
    .select("response")
    .eq("cache_key", key)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data?.response ?? null;
}

export async function setAiCache(
  key: string,
  response: string,
  ttlSeconds = 3600,
): Promise<void> {
  const sb         = await createServerDbClient();
  const expires_at = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  await sb.from("ai_cache").upsert(
    { cache_key: key, response, expires_at },
    { onConflict: "cache_key" },
  );
}
