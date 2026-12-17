// Calls to the Celeray backend. In the browser requests go through the /backend/* rewrite
// (next.config.ts), so the session cookie is first-party. On the server we call BACKEND_URL directly.

export type Me = {
  user: {
    id: string;
    phone: string;
    full_name: string | null;
    username: string | null;
    date_of_birth: string | null;
    birthday_visibility: "everyone" | "communities" | "only_me";
    kyc_level: number;
    market_role: "borrower" | "lender" | "business_lender" | null;
    onboarding_step: "profile" | "community" | "market_role" | "done";
    created_at: string;
  };
  community: {
    id: string;
    name: string;
    type: string;
    member_count: number;
    status: "active" | "pending";
    role: string;
  } | null;
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public body: any = null) {
    super(message);
  }
}

export const SESSION_COOKIE = "celeray_session";

export function backendBase(): string {
  if (typeof window !== "undefined") return "/backend";
  return (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/$/, "");
}

export async function api<T = any>(path: string, init: { method?: string; body?: unknown; cookie?: string } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  let res: Response;
  try {
    res = await fetch(`${backendBase()}${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "network", "Can't reach Celeray right now. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiError(res.status, err.code ?? "error", err.message ?? "Something went wrong. Try again.", err);
  }
  return data as T;
}

/** Where a signed-in user should be sent, based on how far they got through sign-up. */
export function nextRouteFor(me: Me): string {
  switch (me.user.onboarding_step) {
    case "profile": return "/signup?step=about";
    case "community": return "/signup?step=community";
    case "market_role": return "/signup?step=role";
    default: return "/dashboard";
  }
}
