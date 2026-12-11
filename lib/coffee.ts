// "Buy me a coffee": GRID coins tips with friendly amounts (1 coin = 1p; creators keep 70%),
// and the rules that keep the after-like/reply thank-you gentle. Pure, unit-tested.

export const COFFEES = [
  { coins: 100, label: "£1", cups: 1 },
  { coins: 300, label: "£3", cups: 2 },
  { coins: 500, label: "£5", cups: 3 },
] as const;
export const DEFAULT_COFFEE = 300;
export const cups = (coins: number) => "☕".repeat(COFFEES.find((c) => c.coins === coins)?.cups ?? 1);
export const coffeeLabel = (coins: number) => COFFEES.find((c) => c.coins === coins)?.label ?? `${coins} coins`;

export const NUDGE_KEY = "grid:coffee-nudge";
export const NUDGE_PER_CREATOR_MS = 7 * 86_400_000; // once a week per creator
export const NUDGE_AFTER_SUPPORT_MS = 30 * 86_400_000; // not for a month after you supported them
export const NUDGE_MAX_PER_DAY = 2;
export const NUDGE_AUTO_HIDE_MS = 12_000;

export type NudgeState = { never?: boolean; shown?: Record<string, number>; supported?: Record<string, number>; day?: string; count?: number };

const today = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Should the coffee thank-you show for this creator now? */
export function shouldNudge(s: NudgeState, creatorId: string, viewerId: string | null, now = Date.now()): boolean {
  if (!viewerId || viewerId === creatorId || s.never) return false;
  if (now - (s.shown?.[creatorId] ?? 0) < NUDGE_PER_CREATOR_MS) return false;
  if (now - (s.supported?.[creatorId] ?? 0) < NUDGE_AFTER_SUPPORT_MS) return false;
  if (s.day === today(now) && (s.count ?? 0) >= NUDGE_MAX_PER_DAY) return false;
  return true;
}

/** Remember that it was shown (keeps only the last 200 creators). */
export function markShown(s: NudgeState, creatorId: string, now = Date.now()): NudgeState {
  const shown = Object.fromEntries(Object.entries({ ...(s.shown ?? {}), [creatorId]: now }).sort((a, b) => b[1] - a[1]).slice(0, 200));
  const sameDay = s.day === today(now);
  return { ...s, shown, day: today(now), count: (sameDay ? s.count ?? 0 : 0) + 1 };
}

/** Remember that the viewer supported this creator (no thank-you for a month). */
export function markSupported(s: NudgeState, creatorId: string, now = Date.now()): NudgeState {
  const supported = Object.fromEntries(Object.entries({ ...(s.supported ?? {}), [creatorId]: now }).sort((a, b) => b[1] - a[1]).slice(0, 200));
  return { ...s, supported };
}

export function readNudge(): NudgeState {
  try {
    return JSON.parse(window.localStorage.getItem(NUDGE_KEY) || "{}") as NudgeState;
  } catch {
    return {};
  }
}
export function writeNudge(s: NudgeState) {
  try {
    window.localStorage.setItem(NUDGE_KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: the thank-you just shows less smartly */
  }
}

/** Fired when someone likes or replies to a post (the thank-you listens for it). */
export const ENGAGED_EVENT = "grid:engaged";
export type Engaged = { creatorId: string; creatorName: string; postId: string; avatar: string | null };
