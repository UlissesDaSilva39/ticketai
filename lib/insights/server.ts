// Server-only: loads a member's Insights (GRID Link stats, platforms, fans).
import { createAdminClient } from "@/lib/supabase/admin";
import { summarise, type RawEvent } from "./stats";
import { fetchSpotify, fetchYouTube, spotifyEnabled, youtubeEnabled, type PlatformMetric } from "./platforms";

type Snap = { platform: string; captured_on: string; name: string | null; followers: number | null; views: number | null; videos: number | null; popularity: number | null; url: string | null };
export type PlatformCard = { platform: "youtube" | "spotify"; status: "ok" | "not_linked" | "no_keys" | "error"; now: Snap | null; before: Snap | null };

/** Refreshes today's YouTube / Spotify snapshot once a day, then returns now vs the start of the period. */
async function platformCards(userId: string, profile: { youtube: string | null; spotify: string | null }, days: number): Promise<PlatformCard[]> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - (days + 1) * 86400000).toISOString().slice(0, 10);
  const { data: snaps } = await admin.from("platform_stats").select("platform, captured_on, name, followers, views, videos, popularity, url").eq("user_id", userId).gte("captured_on", since).order("captured_on");
  const all = (snaps ?? []) as Snap[];

  const one = async (platform: "youtube" | "spotify"): Promise<PlatformCard> => {
    const value = platform === "youtube" ? profile.youtube : profile.spotify;
    if (!value) return { platform, status: "not_linked", now: null, before: null };
    if (!(platform === "youtube" ? youtubeEnabled() : spotifyEnabled())) return { platform, status: "no_keys", now: null, before: null };
    const mine = all.filter((s) => s.platform === platform);
    let now = mine.find((s) => s.captured_on === today) ?? null;
    let status: PlatformCard["status"] = "ok";
    if (!now) {
      try {
        const m: PlatformMetric | null = platform === "youtube" ? await fetchYouTube(value) : await fetchSpotify(value);
        if (m) {
          const row = { user_id: userId, platform, captured_on: today, name: m.name, followers: m.followers, views: m.views, videos: m.videos, popularity: m.popularity, url: m.url };
          await admin.from("platform_stats").upsert(row, { onConflict: "user_id,platform,captured_on" });
          now = row;
        } else status = "error";
      } catch (e) {
        console.error(`[insights] ${platform}:`, e instanceof Error ? e.message : e);
        status = "error";
      }
    }
    const before = mine.find((s) => s.captured_on !== today) ?? null;
    return { platform, status: now ? "ok" : status, now: now ?? mine.at(-1) ?? null, before };
  };
  return Promise.all([one("youtube"), one("spotify")]);
}

export async function loadInsights(userId: string, days: number) {
  const admin = createAdminClient();
  const from = new Date(Date.now() - 2 * days * 86400000).toISOString();
  const start = new Date(Date.now() - days * 86400000).toISOString();
  const [{ data: rows, error }, { data: profile }, { count: fansNew }, { count: fansTotal }, { data: reports }] = await Promise.all([
    admin.from("link_events").select("type, created_at, label, referrer, visitor_hash").eq("page_user_id", userId).gte("created_at", from).order("created_at").limit(100000),
    admin.from("profiles").select("username, full_name, youtube, spotify").eq("id", userId).maybeSingle(),
    admin.from("link_subscribers").select("id", { count: "exact", head: true }).eq("page_user_id", userId).gte("created_at", start),
    admin.from("link_subscribers").select("id", { count: "exact", head: true }).eq("page_user_id", userId),
    admin.from("insights_reports").select("id, period_days, content, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1),
  ]);
  if (error) throw new Error(error.message);
  const summary = summarise((rows ?? []) as RawEvent[], days);
  const platforms = await platformCards(userId, { youtube: profile?.youtube ?? null, spotify: profile?.spotify ?? null }, days).catch(() => [] as PlatformCard[]);
  return { summary, platforms, fans: { total: fansTotal ?? 0, new: fansNew ?? 0 }, profile, report: reports?.[0] ?? null };
}
export type Insights = Awaited<ReturnType<typeof loadInsights>>;
