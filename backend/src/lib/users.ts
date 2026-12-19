import { query } from "./db";
import { maskPhone } from "./validate";

export type OnboardingStep = "profile" | "community" | "market_role" | "done";

type UserRow = {
  id: string;
  phone: string;
  full_name: string | null;
  username: string | null;
  date_of_birth: string | null;
  birthday_visibility: string;
  kyc_level: number;
  market_role: string | null;
  onboarding_step: OnboardingStep;
  created_at: Date;
  community_id: string | null;
  community_name: string | null;
  community_type: string | null;
  community_member_count: number | null;
  membership_status: string | null;
  membership_role: string | null;
  is_admin: boolean;
};

export async function loadMe(userId: string) {
  const { rows } = await query<UserRow>(
    `SELECT u.id, u.phone, u.full_name, u.username, to_char(u.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
            u.birthday_visibility, u.kyc_level, u.market_role, u.onboarding_step, u.created_at,
            c.id AS community_id, c.name AS community_name, c.type AS community_type,
            c.member_count AS community_member_count, m.status AS membership_status, m.role AS membership_role,
            p.is_admin
       FROM users u
       JOIN profiles p ON p.id = u.id
       LEFT JOIN LATERAL (
         SELECT community_id, 'active' AS status, role FROM community_members WHERE user_id = u.id
         UNION ALL
         SELECT community_id, 'pending', 'member' FROM community_join_requests WHERE user_id = u.id AND status = 'pending'
         LIMIT 1
       ) m ON true
       LEFT JOIN sub_communities c ON c.id = m.community_id
      WHERE u.id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    user: {
      id: r.id,
      phone: maskPhone(r.phone),
      full_name: r.full_name,
      username: r.username,
      date_of_birth: r.date_of_birth,
      birthday_visibility: r.birthday_visibility,
      kyc_level: r.kyc_level,
      market_role: r.market_role,
      onboarding_step: r.onboarding_step,
      created_at: r.created_at,
      is_admin: r.is_admin,
    },
    community: r.community_id
      ? {
          id: r.community_id,
          name: r.community_name,
          type: r.community_type,
          member_count: r.community_member_count,
          status: r.membership_status,
          role: r.membership_role,
        }
      : null,
  };
}
