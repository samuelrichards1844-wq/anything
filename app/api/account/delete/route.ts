import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { api, ApiError, SESSION_COOKIE } from "@/lib/api";

// The backend checks the wallet, anonymises the account and ends every session (POST /me/delete).
export async function DELETE(req: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { confirmation } = await req.json().catch(() => ({}));
  try {
    await api("/me/delete", { body: { confirmation }, cookie: `${SESSION_COOKIE}=${token}` });
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError(500, "error", "Failed to delete account");
    return NextResponse.json({ error: err.message }, { status: err.status || 500 });
  }
  const res = NextResponse.json({ success: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
