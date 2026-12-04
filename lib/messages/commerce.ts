// Messaging M1: GRID products inside conversations. Pure (unit-tested).

/** Someone is about to pay (or ask to be paid) outside GRID. Used for a gentle, protective tip. */
const OFF_PLATFORM = [
  /\bbank\s*transfer\b/i, /\bsort\s*code\b/i, /\baccount\s*(no|number)\b/i, /\biban\b/i,
  /\bpay\s*pal\b/i, /\bpaypal\.me\b/i, /\bvenmo\b/i, /\bcash\s*app\b/i, /\brevolut\b/i, /\bwise\.com\b/i, /\bmonzo\.me\b/i,
  /\b(pay|paid|send)\s+(you|me)\s+(directly|in\s+cash|cash)\b/i, /\b(outside|off)\s+(of\s+)?grid\b/i,
];
export const mentionsOffPlatformPayment = (text: string) => OFF_PLATFORM.some((r) => r.test(text));

export type ItemRef = { kind: "listing" | "gear" | "service" | "licence" | "event"; id: string };
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const LINKS: [RegExp, ItemRef["kind"]][] = [
  [new RegExp(`/services/(${UUID})(?![\\w/-])`, "gi"), "service"],
  [new RegExp(`/marketplace/gear/(${UUID})(?![\\w/-])`, "gi"), "gear"],
  [new RegExp(`/licensing/deal/(${UUID})(?![\\w/-])`, "gi"), "licence"],
  [new RegExp(`/events?/(${UUID})(?![\\w/-])`, "gi"), "event"],
  [new RegExp(`/marketplace\\?listing=(${UUID})(?![\\w-])`, "gi"), "listing"],
];

/** GRID items linked in a message (at most 3, no repeats), so the chat can show product cards. */
export function itemLinks(text: string): ItemRef[] {
  const out: ItemRef[] = [];
  for (const [re, kind] of LINKS) {
    for (const m of text.matchAll(re)) {
      const id = m[1].toLowerCase();
      if (!out.some((r) => r.kind === kind && r.id === id)) out.push({ kind, id });
    }
  }
  return out.slice(0, 3);
}

/** The link to share for an item (what "Share something you sell" puts in the message). */
export function shareLink(origin: string, i: { kind: string; id: string }): string {
  const path = i.kind === "service" ? `/services/${i.id}` : i.kind === "gear" ? `/marketplace/gear/${i.id}` : i.kind === "licence" ? `/licensing/deal/${i.id}` : i.kind === "event" ? `/events/${i.id}` : `/marketplace?listing=${i.id}`;
  return origin.replace(/\/$/, "") + path;
}

/** The weekly new-chats meter in the inbox. */
export function meter(a: { used: number; limit: number; tier: string }) {
  if (!Number.isFinite(a.limit)) return null; // Premium: unlimited, no meter
  const used = Math.min(a.used, a.limit);
  const left = Math.max(0, a.limit - a.used);
  return {
    pct: a.limit ? Math.round((used / a.limit) * 100) : 100,
    label: `${used} of ${a.limit} used`,
    left,
    upsell: a.tier === "free" ? "Go Pro for 30 a week, or Premium for unlimited." : "Go Premium for unlimited new chats.",
    full: left === 0,
  };
}
