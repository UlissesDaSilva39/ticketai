// GRID Reels: plain helpers (no database), shared by the server, the pages and the tests.
import type { ShopItem } from "@/lib/posts/shop";

export type Reel = {
  id: string;
  videoUrl: string;
  caption: string | null;
  audio: string | null;
  createdAt: string;
  likes: number;
  comments: number;
  views: number;
  boosted: boolean;
  liked: boolean;
  saved: boolean;
  item: ShopItem | null;
  author: { id: string; name: string; username: string | null; avatar: string | null; following: boolean; isMe: boolean };
};

export type ReelTab = "foryou" | "following" | "shop";
export const REEL_TABS: ReelTab[] = ["foryou", "following", "shop"];
export const isReelTab = (t: unknown): t is ReelTab => typeof t === "string" && (REEL_TABS as string[]).includes(t);

/** Reels can be up to 90 seconds (ordinary feed videos stay at 60). */
export const MAX_REEL_SECONDS = 90;
export const REELS_PAGE = 8;

/** "1.2k", "860", "3.4M" */
export function shortCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "0";
  if (n < 1000) return String(Math.floor(n));
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, "")}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

/** A visitor's browser key (set as a cookie) or a member's id, used to count each view once a day. */
export const VIEWER_KEY = /^[A-Za-z0-9-]{8,80}$/;

/**
 * For you: paid boosts first (a "Promoted" label), then the rest newest first,
 * without showing a boosted reel twice.
 */
export function orderReels<T extends { id: string }>(rows: T[], boosted: T[]): (T & { boosted?: boolean })[] {
  const ids = new Set(boosted.map((b) => b.id));
  return [...boosted.map((b) => ({ ...b, boosted: true })), ...rows.filter((r) => !ids.has(r.id))];
}

/** Checks a reel before posting. Returns an error message, or null. */
export function checkReel(input: { seconds: number | null | undefined; caption: string }): string | null {
  if (input.seconds !== null && input.seconds !== undefined && input.seconds > MAX_REEL_SECONDS + 0.5) return `Reels can be up to ${MAX_REEL_SECONDS} seconds. Trim your video and try again.`;
  if (input.caption.length > 2000) return "Keep the caption under 2,000 characters.";
  return null;
}
