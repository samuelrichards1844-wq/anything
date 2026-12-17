import { cookies } from "next/headers";
import { api, SESSION_COOKIE, type Me } from "@/lib/api";
import { applyMe, makeClient } from "./client";

/** Server components: the demo client, signed in as whoever holds the session cookie. */
export async function createServerDemoClient() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  let mePromise: Promise<Me | null> | null = null;
  const resolveMe = () =>
    (mePromise ??= token
      ? api<Me>("/me", { cookie: `${SESSION_COOKIE}=${token}` })
          .then((me) => {
            applyMe(me);
            return me;
          })
          .catch(() => null)
      : Promise.resolve(null));
  return makeClient(resolveMe);
}
