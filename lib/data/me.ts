import { cache } from "react";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type Me = {
  id: string;
  full_name: string;
  username: string | null;
  avatar_url: string | null;
  role: string;                // tier: newcomer … odogwu
  account_health: number;
  wallet_balance: number;
  cely_balance: number;        // points
  community_id: string | null;
  date_of_birth: string | null;
  is_verified: boolean;
  is_admin: boolean;
  created_at: string;
  /** Activity score (chat, wishes, contributions, check-ins). Separate from account health. */
  engagement_score: number;
  /** Daily streak (migration 008); undefined before it runs. */
  streak_current?: number;
  streak_best?: number;
  streak_last_day?: string | null;
};

export type Community = {
  id: string;
  name: string;
  member_count: number;
  code?: string | null;
  type?: string | null;
  mod_id?: string | null;
  /** Community wallet (migration 004); 0 before it runs. */
  wallet_balance: number;
  /** Set when Celeray has verified the community (backend migration 026). */
  verified_at?: string | null;
  /** The signed-in member runs this community (sub_communities.mod_id). */
  isAdmin: boolean;
};

/** The signed-in member, loaded once per request. */
export const getMe = cache(async () => {
  const supabase = await createServerSupabaseClient();
  // Verified locally when the project uses JWT signing keys; no Auth round trip.
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub as string | undefined;
  if (!userId) return { supabase, me: null as Me | null, community: null as Community | null };

  // Profile and community in one round trip; the plain query is the fallback.
  let { data: prof, error: profErr } = await supabase
    .from("profiles")
    .select("*, community:sub_communities!community_id(*)")
    .eq("id", userId)
    .single();
  if (profErr) {
    ({ data: prof } = await supabase.from("profiles").select("*").eq("id", userId).single());
  }

  const me: Me | null = prof
    ? {
        id: prof.id,
        full_name: prof.full_name ?? "",
        username: prof.username ?? null,
        avatar_url: prof.avatar_url ?? null,
        role: (prof.role || prof.tier || "newcomer").toLowerCase(),
        account_health: Number(prof.account_health ?? 50),
        wallet_balance: Number(prof.wallet_balance ?? 0),
        cely_balance: Number(prof.cely_balance ?? 0),
        community_id: prof.community_id ?? null,
        date_of_birth: prof.date_of_birth ?? null,
        is_verified: !!prof.is_verified,
        is_admin: !!prof.is_admin,
        created_at: prof.created_at,
        engagement_score: Number(prof.engagement_score ?? 0),
        streak_current: prof.streak_current === undefined ? undefined : Number(prof.streak_current ?? 0),
        streak_best: prof.streak_best === undefined ? undefined : Number(prof.streak_best ?? 0),
        streak_last_day: prof.streak_last_day ?? null,
      }
    : null;

  let community: Community | null = null;
  if (me?.community_id) {
    const c = prof?.community ?? (await supabase
      .from("sub_communities")
      .select("*")
      .eq("id", me.community_id)
      .single()).data;
    if (c) {
      community = {
        id: c.id,
        name: c.name,
        member_count: Number(c.member_count ?? 0),
        code: c.community_code ?? c.code ?? null,
        type: c.type ?? c.category ?? null,
        mod_id: c.mod_id ?? null,
        wallet_balance: Number(c.wallet_balance ?? 0),
        isAdmin: !!me && c.mod_id === me.id,
      };
    }
  }

  return { supabase, me, community };
});
