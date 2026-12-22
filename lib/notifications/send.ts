import { createClient } from "@/lib/db/client";
import { sendPushToUser } from "./push";

const supabaseAdmin = createClient();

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

// Quiet hours (Settings): no push alerts for these types between the member's start and end hour,
// Lagos time. Money and security (payment, contribution, gift, health, reminder) always come through.
// The notification is still saved, so it shows in the app.
const QUIET_TYPES = new Set<NotificationType>(["chat", "community", "birthday", "role", "system"]);

export function isQuietHour(start: number | null, end: number | null, now = new Date()): boolean {
  if (start == null || end == null || start === end) return false;
  const hour = (now.getUTCHours() + 1) % 24; // Lagos is UTC+1 all year
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

async function inQuietHours(userId: string, type: NotificationType): Promise<boolean> {
  if (!QUIET_TYPES.has(type)) return false;
  const { data } = await supabaseAdmin.from("profiles").select("quiet_hours_start, quiet_hours_end").eq("id", userId).maybeSingle();
  const row = data as { quiet_hours_start: number | null; quiet_hours_end: number | null } | null;
  return isQuietHour(row?.quiet_hours_start ?? null, row?.quiet_hours_end ?? null);
}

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
  else if (!(await inQuietHours(payload.userId, payload.type))) sendPushToUser(payload.userId, {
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
    targetIds.map(async uid => {
      if (await inQuietHours(uid, payload.type)) return;
      await sendPushToUser(uid, {
        title: payload.title, message: payload.message,
        type: payload.type, actionUrl: payload.actionUrl ?? "/dashboard",
      });
    })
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
