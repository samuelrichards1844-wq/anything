// Seasonal events. A static list for now: add an entry to run a new season.

export type SeasonEvent = {
  slug: string;
  name: string;
  /** Inclusive dates, YYYY-MM-DD, in Lagos time. */
  starts: string;
  ends: string;
  blurb: string;
  colour: string;
  ways: { letter: string; title: string; sub: string; href: string }[];
};

export const EVENTS: SeasonEvent[] = [
  {
    slug: "owambe",
    name: "Owambe Season",
    starts: "2026-12-15",
    ends: "2026-12-31",
    blurb: "Celebrate with your community this December. Every gift, wish and game you join this season counts towards your season record.",
    colour: "#B45309",
    ways: [
      { letter: "G", title: "Send a celebration gift", sub: "Gifts to anyone celebrating this month", href: "/community/celebrations" },
      { letter: "W", title: "Write a birthday wish", sub: "Once per person, on their day", href: "/community/celebrations" },
      { letter: "P", title: "Play community games", sub: "Join a game night in your community", href: "/community/games" },
    ],
  },
];

const DAY = 86_400_000;
const lagos = (d: string, endOfDay = false) => new Date(`${d}T${endOfDay ? "23:59:59" : "00:00:00"}+01:00`);

export function eventWindow(e: SeasonEvent) {
  return { start: lagos(e.starts), end: lagos(e.ends, true) };
}

export function eventState(e: SeasonEvent, now = new Date()) {
  const { start, end } = eventWindow(e);
  const total = end.getTime() - start.getTime();
  const live = now >= start && now <= end;
  const daysLeft = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY));
  const pct = Math.min(100, Math.max(0, ((now.getTime() - start.getTime()) / total) * 100));
  return { live, upcoming: now < start, over: now > end, daysLeft, pct };
}

/** The event running now, if any. */
export function currentEvent(now = new Date()) {
  return EVENTS.find(e => eventState(e, now).live) ?? null;
}

export function eventBySlug(slug: string) {
  return EVENTS.find(e => e.slug === slug) ?? null;
}

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export function eventDates(e: SeasonEvent) {
  const [, sm, sd] = e.starts.split("-").map(Number);
  const [, em, ed] = e.ends.split("-").map(Number);
  return sm === em ? `${sd}–${ed} ${MONTHS[em - 1]}` : `${sd} ${MONTHS[sm - 1]} – ${ed} ${MONTHS[em - 1]}`;
}
