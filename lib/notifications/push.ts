import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export interface PushPayload {
  title:      string;
  message:    string;
  type?:      string;
  actionUrl?: string;
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  webpush.setVapidDetails(
    `mailto:${process.env.VAPID_EMAIL || "admin@celeray.app"}`,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  const { data: subs } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth_key")
    .eq("user_id", userId);

  if (!subs || subs.length === 0) return;

  const expiredIds: string[] = [];

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
          JSON.stringify(payload)
        );
      } catch (err: any) {
        // 410 Gone = subscription expired; clean it up
        if (err?.statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          console.error("[Push] Send failed:", err?.message);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await supabaseAdmin
      .from("push_subscriptions")
      .delete()
      .in("id", expiredIds);
  }
}

export async function sendPushToCommunity(
  communityId: string,
  excludeUserId: string,
  payload: PushPayload
): Promise<void> {
  const { data: members } = await supabaseAdmin
    .from("community_members")
    .select("user_id")
    .eq("community_id", communityId)
    .neq("user_id", excludeUserId);

  if (!members || members.length === 0) return;

  await Promise.allSettled(
    members.map(m => sendPushToUser(m.user_id, payload))
  );
}
