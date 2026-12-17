// Demo data for the parts of the app that are not on the new backend yet.
// Shapes follow the columns the existing pages read. Dates are relative to "now" so
// birthdays, due dates and activity always look current.

export const DEMO_USER_ID = "u-me";
export const DEMO_COMMUNITY_ID = "c-allen";

type Row = Record<string, any>;

const DAY = 86_400_000;
const iso = (offsetDays = 0, hour = 10) => {
  const d = new Date(Date.now() + offsetDays * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const dateOnly = (offsetDays: number) => iso(offsetDays).slice(0, 10);
/** A date of birth whose next birthday is `inDays` from today. */
const dobIn = (inDays: number, age: number) => {
  const d = new Date(Date.now() + inDays * DAY);
  d.setFullYear(d.getFullYear() - age);
  return d.toISOString().slice(0, 10);
};

function profile(p: Row): Row {
  return {
    username: null,
    role: "contributor",
    tier: "standard",
    is_verified: true,
    is_admin: false,
    kyc_status: "verified",
    engagement_score: 400,
    account_health: 75,
    wallet_balance: 0,
    cely_balance: 0,
    balance_locked: 0,
    community_id: DEMO_COMMUNITY_ID,
    avatar_url: null,
    bio: null,
    location: "Ikeja, Lagos",
    wallet_address: null,
    followers_count: 12,
    following_count: 9,
    birthday_eligible: true,
    verified_dob: true,
    total_contributed: 0,
    total_received: 0,
    consecutive_payments: 0,
    referral_count: 0,
    shipping_address: null,
    notification_preferences: { messages: true, gifts: true, birthdays: true, system: true },
    notif_messages: true,
    notif_gifts: true,
    notif_birthdays: true,
    notif_system: true,
    created_at: iso(-420),
    ...p,
  };
}

export function buildFixtures(): Record<string, Row[]> {
  const profiles = [
    profile({
      id: DEMO_USER_ID, full_name: "You", username: "you", role: "reliable", tier: "standard",
      date_of_birth: dobIn(89, 30), wallet_balance: 248_500, cely_balance: 2_140, balance_locked: 15_000,
      account_health: 80, engagement_score: 640, total_contributed: 86_000, total_received: 0,
      consecutive_payments: 12, created_at: iso(-485),
    }),
    profile({ id: "u-tunde", full_name: "Tunde Bakare", username: "tunde.b", role: "contributor", date_of_birth: dobIn(0, 30), engagement_score: 520 }),
    profile({ id: "u-mamachi", full_name: "Chioma Eze", username: "mama_chi", role: "odogwu", tier: "premium", date_of_birth: dobIn(9, 60), engagement_score: 910, account_health: 96 }),
    profile({ id: "u-kunle", full_name: "Kunle Adeyemi", username: "kunle99", role: "reliable", date_of_birth: dobIn(4, 34), engagement_score: 842 }),
    profile({ id: "u-adaeze", full_name: "Adaeze Nwosu", username: "adaeze", role: "champion", date_of_birth: dobIn(2, 25), engagement_score: 798 }),
    profile({ id: "u-okafor", full_name: "Emeka Okafor", username: "okafor_chair", role: "odogwu", tier: "premium", is_admin: false, date_of_birth: dobIn(18, 52), engagement_score: 880, account_health: 94 }),
    profile({ id: "u-ngozi", full_name: "Ngozi Eze", username: "ngozi.e", role: "champion", date_of_birth: dobIn(140, 41), engagement_score: 700 }),
    profile({ id: "u-blessing", full_name: "Blessing Okon", username: "blessing.o", role: "contributor", date_of_birth: dobIn(6, 27), engagement_score: 380 }),
    profile({ id: "u-femi", full_name: "Femi Kolawole", username: "femi_k", role: "newcomer", date_of_birth: dobIn(200, 23), engagement_score: 631, account_health: 62 }),
  ];

  const members = profiles.map((p, i) => ({
    id: `cm-${p.id}`,
    community_id: DEMO_COMMUNITY_ID,
    user_id: p.id,
    role: p.id === "u-okafor" ? "admin" : p.id === "u-ngozi" ? "moderator" : "member",
    contributions_made: 10 + i,
    contributions_missed: i === 8 ? 2 : 0,
    joined_at: iso(-400 + i * 20),
  }));

  const channels = [
    { id: "ch-general", community_id: DEMO_COMMUNITY_ID, name: "general-chat", type: "text", description: "Everyday talk on the street", position: 1 },
    { id: "ch-announcements", community_id: DEMO_COMMUNITY_ID, name: "announcements", type: "announcement", description: "Admins and moderators post", position: 2 },
    { id: "ch-celebrations", community_id: DEMO_COMMUNITY_ID, name: "celebrations", type: "birthday", description: "Birthdays and wishes", position: 3 },
    { id: "ch-games", community_id: DEMO_COMMUNITY_ID, name: "games", type: "games", description: "WHOT, Ludo, Chess and more", position: 4 },
  ];

  const msg = (id: string, user: Row, channel: string, content: string, minutesAgo: number, extra: Row = {}) => ({
    id, community_id: DEMO_COMMUNITY_ID, channel, user_id: user.id, author_name: user.full_name,
    author_role: user.role, author_tier: user.tier, content, cely_earned: 2, type: "text",
    reply_to_id: null, edited_at: null, audio_url: null,
    created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), ...extra,
  });
  const byId = Object.fromEntries(profiles.map((p) => [p.id, p]));
  const community_messages = [
    msg("m1", byId["u-kunle"], "general-chat", "Who has the plumber's number? Water has been leaking by the gate since morning", 95),
    msg("m2", byId["u-mamachi"], "general-chat", "Sent it to you privately. He's coming at 2pm", 93),
    msg("m3", byId["u-okafor"], "announcements", "End-of-year meeting: Saturday 4pm at the community hall. We'll vote on the gate project.", 180, { type: "announcement" }),
    msg("m4", byId["u-ngozi"], "announcements", "Water will be off Thursday, 9am to 2pm. Store some water on Wednesday night.", 60 * 26, { type: "announcement" }),
    msg("m5", byId["u-adaeze"], "celebrations", "Happy birthday @tunde.b! Wishing you a big year ahead.", 240),
    msg("m6", byId["u-kunle"], "games", "WHOT tournament Saturday 8pm. 32 joined so far!", 60 * 50),
  ];

  const tx = (id: string, type: string, amount: number, description: string, daysAgo: number, extra: Row = {}) => ({
    id, user_id: DEMO_USER_ID, recipient_id: null, type, amount, cely_amount: 0, description,
    note: null, paystack_reference: null, status: "completed", created_at: iso(-daysAgo, 12), ...extra,
  });
  const transactions = [
    tx("t1", "contribution", -10_000, "Birthday contribution · @tunde.b", 0, { recipient_id: "u-tunde" }),
    tx("t2", "wallet_topup", 50_000, "Added money · bank transfer", 5),
    tx("t3", "gift_sent", -2_000, "Gift to @adaeze", 7, { recipient_id: "u-adaeze" }),
    tx("t4", "task_reward", 500, "Daily check-in reward", 8, { cely_amount: 20 }),
    tx("t5", "credit", 25_000, "Bank transfer", 12),
    tx("t6", "contribution", -10_000, "Birthday contribution · @kunle99", 30, { recipient_id: "u-kunle" }),
  ];

  const notifications = [
    { id: "n1", user_id: DEMO_USER_ID, title: "@tunde.b turns 30 today", message: "Send a gift or write a wish in Celebrations.", type: "birthday", is_read: false, action_url: "/dashboard/birthdays", created_at: iso(0, 7) },
    { id: "n2", user_id: DEMO_USER_ID, title: "₦25,000 added to your wallet", message: "Bank transfer received.", type: "payment", is_read: false, action_url: "/dashboard/wallet", created_at: iso(-1, 9) },
    { id: "n3", user_id: DEMO_USER_ID, title: "@okafor_chair posted in Announcements", message: "End-of-year meeting: Saturday 4pm.", type: "community", is_read: true, action_url: "/dashboard/community", created_at: iso(-1, 9) },
    { id: "n4", user_id: DEMO_USER_ID, title: "@adaeze's birthday is in 2 days", message: "Your contribution will be due on the day.", type: "reminder", is_read: true, action_url: "/dashboard/birthdays", created_at: iso(-2, 8) },
  ];

  const scheduled_contributions = profiles
    .filter((p) => p.id !== DEMO_USER_ID)
    .map((p, i) => {
      const dob = new Date(p.date_of_birth);
      const next = new Date();
      next.setMonth(dob.getMonth(), dob.getDate());
      if (next.getTime() < Date.now() - DAY) next.setFullYear(next.getFullYear() + 1);
      const due = next.toISOString().slice(0, 10);
      const paid = p.id === "u-tunde";
      return {
        id: `sc-${i}`, contributor_id: DEMO_USER_ID, recipient_id: p.id, community_id: DEMO_COMMUNITY_ID,
        amount: 10_000, due_date: due, status: paid ? "paid" : "pending", paid_at: paid ? iso(0, 9) : null,
        reminder_48h_sent: false, reminder_24h_sent: false, created_at: iso(-30),
      };
    });

  const birthday_progress = [
    { id: "bp-tunde", user_id: "u-tunde", birthday_date: dateOnly(0), target_amount: 80_000, collected_amount: 62_000, voluntary_gifts: 12_000, contributor_count: 23, is_active: true, payout_processed: false, window_opens_at: iso(-2) },
    { id: "bp-me", user_id: DEMO_USER_ID, birthday_date: dateOnly(89), target_amount: 80_000, collected_amount: 0, voluntary_gifts: 0, contributor_count: 0, is_active: false, payout_processed: false, window_opens_at: iso(87) },
  ];

  return {
    profiles,
    sub_communities: [{
      id: DEMO_COMMUNITY_ID, name: "Allen Avenue Residents", community_code: "ALLEN-248", tier: "standard",
      member_count: 248, max_members: 300, reserve_balance: 1_240_500, min_contribution_amount: 1_000,
      minimum_label: "₦1,000", min_months_until_birthday: 0, banner_color: "#39774F", created_at: iso(-600),
    }],
    communities: [{ id: DEMO_COMMUNITY_ID, name: "Allen Avenue Residents" }],
    community_members: members,
    community_channels: channels,
    community_messages,
    community_channel_reads: [],
    transactions,
    notifications,
    scheduled_contributions,
    birthday_progress,
    birthday_wishes: [
      { id: "bw1", sender_id: "u-mamachi", recipient_id: "u-tunde", message: "Happy 30th my son! More grace and long life.", created_at: iso(0, 8) },
      { id: "bw2", sender_id: "u-kunle", recipient_id: "u-tunde", message: "Odogwu! Enjoy your day, bro.", created_at: iso(0, 9) },
    ],
    saved_birthdays: [
      { id: "sb1", user_id: DEMO_USER_ID, saved_user_id: "u-adaeze", created_at: iso(-20) },
    ],
    direct_messages: [
      { id: "dm1", sender_id: "u-kunle", recipient_id: DEMO_USER_ID, content: "Thanks for the plumber, he fixed it", type: "text", is_read: false, created_at: iso(0, 12) },
      { id: "dm2", sender_id: DEMO_USER_ID, recipient_id: "u-kunle", content: "Nice one", type: "text", is_read: true, created_at: iso(0, 12) },
    ],
    follows: [{ id: "f1", follower_id: DEMO_USER_ID, following_id: "u-kunle", created_at: iso(-50) }],
    saved_bank_accounts: [
      { id: "ba1", user_id: DEMO_USER_ID, bank_name: "Demo Bank", bank_code: "000", account_number: "0123454521", account_name: "Demo Account", is_default: true, created_at: iso(-60) },
    ],
    saved_cards: [],
    game_challenges: [],
    game_challenge_players: [],
    app_announcements: [],
    wishlist_items: [],
    affiliate_products: [],
    support_tickets: [],
    mod_flags: [],
    flags: [],
    admin_logs: [],
  };
}
