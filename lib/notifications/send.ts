import { createClient } from "@supabase/supabase-js";
import { sendPushToUser } from "./push";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export type NotificationType =
  | "birthday"
  | "contribution"
  | "payment"
  | "community"
  | "health"
  | "role"
  | "gift"
  | "chat"
  | "system"
  | "reminder";

export interface NotificationPayload {
  userId:     string;
  title:      string;
  message:    string;
  type:       NotificationType;
  actionUrl?: string;
  metadata?:  Record<string, unknown>;
}

// Maps notification types to the profiles column that gates them.
// Types not listed here are always sent regardless of prefs.
const TYPE_PREF_COL: Partial<Record<NotificationType, string>> = {
  chat:     "notif_messages",
  gift:     "notif_gifts",
  birthday: "notif_birthdays",
  system:   "notif_system",
};

export async function sendNotification(payload: NotificationPayload): Promise<void> {
  // Check user preference before sending
  const prefCol = TYPE_PREF_COL[payload.type];
  if (prefCol) {
    const { data: prefs } = await supabaseAdmin
      .from("profiles")
      .select("notif_messages, notif_gifts, notif_birthdays, notif_system")
      .eq("id", payload.userId)
      .single();
    const row = prefs as unknown as Record<string, unknown> | null;
    if (row && row[prefCol] === false) return;
  }

  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id:    payload.userId,
    title:      payload.title,
    message:    payload.message,
    type:       payload.type,
    action_url: payload.actionUrl ?? null,
    metadata:   payload.metadata ?? {},
  });
  if (error) console.error("[Notification] Failed to insert:", error.message);
  else sendPushToUser(payload.userId, {
    title: payload.title, message: payload.message,
    type: payload.type, actionUrl: payload.actionUrl ?? "/dashboard",
  }).catch(console.error);
}

export async function sendNotificationToMany(
  userIds: string[],
  payload: Omit<NotificationPayload, "userId">
): Promise<void> {
  if (userIds.length === 0) return;

  // Filter out users who have opted out of this notification type
  const prefCol = TYPE_PREF_COL[payload.type];
  let targetIds = userIds;
  if (prefCol) {
    const { data: prefs } = await supabaseAdmin
      .from("profiles")
      .select("id, notif_messages, notif_gifts, notif_birthdays, notif_system")
      .in("id", userIds);
    const rows = (prefs || []) as unknown as Array<Record<string, unknown>>;
    targetIds = rows
      .filter(p => p[prefCol] !== false)
      .map(p => p["id"] as string);
  }

  if (targetIds.length === 0) return;

  const rows = targetIds.map(uid => ({
    user_id:    uid,
    title:      payload.title,
    message:    payload.message,
    type:       payload.type,
    action_url: payload.actionUrl ?? null,
    metadata:   payload.metadata ?? {},
  }));
  const { error } = await supabaseAdmin.from("notifications").insert(rows);
  if (error) console.error("[Notification] Bulk insert failed:", error.message);
  else Promise.allSettled(
    targetIds.map(uid => sendPushToUser(uid, {
      title: payload.title, message: payload.message,
      type: payload.type, actionUrl: payload.actionUrl ?? "/dashboard",
    }))
  ).catch(console.error);
}

export async function sendNotificationToAdmins(
  payload: Omit<NotificationPayload, "userId">
): Promise<void> {
  const { data: admins } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("is_admin", true);
  if (!admins || admins.length === 0) return;
  await sendNotificationToMany(admins.map(a => a.id), payload);
}

export async function sendNotificationToCommunityMods(
  communityId: string,
  payload: Omit<NotificationPayload, "userId">
): Promise<void> {
  const { data: mods } = await supabaseAdmin
    .from("community_members")
    .select("user_id")
    .eq("community_id", communityId)
    .eq("is_mod", true);

  if (!mods || mods.length === 0) return;
  await sendNotificationToMany(mods.map(m => m.user_id), payload);
}

export async function sendNotificationToCommunity(
  communityId: string,
  excludeUserId: string | null,
  payload: Omit<NotificationPayload, "userId">
): Promise<void> {
  let query = supabaseAdmin
    .from("community_members")
    .select("user_id")
    .eq("community_id", communityId);

  if (excludeUserId) query = query.neq("user_id", excludeUserId);

  const { data: members } = await query;
  if (!members || members.length === 0) return;
  await sendNotificationToMany(members.map(m => m.user_id), payload);
}
