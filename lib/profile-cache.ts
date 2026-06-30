// Module-level cache — survives across navigations in the same browser session.
// TTL of 60 s keeps data fresh without re-fetching on every page visit.

let cached: { data: any; userId: string; ts: number } | null = null;
const TTL = 60_000;

export async function getCachedProfile(supabase: any, userId: string) {
  if (cached && cached.userId === userId && Date.now() - cached.ts < TTL) {
    return cached.data;
  }
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (data) cached = { data, userId, ts: Date.now() };
  return data;
}

export function invalidateProfileCache() {
  cached = null;
}
