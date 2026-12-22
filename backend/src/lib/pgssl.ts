// SSL for the Postgres connection. Local databases and private-network hosts (Render's internal
// URL uses a bare hostname like "dpg-abc123-a", no dots) connect without SSL; anything reached over
// the internet (Neon, Render's external URL) must present a valid certificate.
export function pgSsl(url: string): { rejectUnauthorized: boolean } | undefined {
  let host = "";
  try { host = new URL(url).hostname; } catch { return { rejectUnauthorized: true }; }
  if (host === "localhost" || host === "127.0.0.1" || !host.includes(".")) return undefined;
  return { rejectUnauthorized: true };
}
