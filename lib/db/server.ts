import { cookies } from "next/headers";
import { api, SESSION_COOKIE, type Me } from "@/lib/api";
import { makeClient, makeTransport } from "./client";

/** Server components and API routes: acts as whoever holds the session cookie. */
export async function createServerDbClient() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const cookie = token ? `${SESSION_COOKIE}=${token}` : null;
  let mePromise: Promise<Me | null> | null = null;
  const resolveMe = () =>
    (mePromise ??= cookie ? api<Me>("/me", { cookie }).catch(() => null) : Promise.resolve(null));
  return makeClient(makeTransport({ kind: "cookie", cookie }), resolveMe, "cookie", cookie);
}
