// Public numbers from YouTube and Spotify for a member's own channels.
// YouTube: YOUTUBE_API_KEY (Google Cloud, "YouTube Data API v3").
// Spotify: SPOTIFY_CLIENT_ID + SPOTIFY_CLIENT_SECRET (developer.spotify.com).
// Without the keys the dashboard simply shows "Add your keys" / "Connect".

export type PlatformMetric = { platform: "youtube" | "spotify"; name: string; followers: number | null; views: number | null; videos: number | null; popularity: number | null; url: string };

const YT = () => process.env.YOUTUBE_API_BASE || "https://www.googleapis.com/youtube/v3";
const SP_API = () => process.env.SPOTIFY_API_BASE || "https://api.spotify.com/v1";
const SP_AUTH = () => process.env.SPOTIFY_ACCOUNTS_BASE || "https://accounts.spotify.com";

export const youtubeEnabled = () => !!process.env.YOUTUBE_API_KEY;
export const spotifyEnabled = () => !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);

/** "@maya", "maya", youtube.com/@maya, youtube.com/channel/UC… → what to ask YouTube for. */
export function parseYouTube(v: string | null | undefined): { handle: string } | { id: string } | null {
  if (!v) return null;
  const s = v.trim();
  const ch = s.match(/youtube\.com\/channel\/(UC[\w-]{20,})/i) || s.match(/^(UC[\w-]{20,})$/);
  if (ch) return { id: ch[1] };
  const h = s.match(/youtube\.com\/@([\w.-]{3,30})/i) || s.match(/^@?([\w.-]{3,30})$/);
  return h ? { handle: h[1] } : null;
}

/** open.spotify.com/artist/<id>, spotify:artist:<id> or a bare id → the artist id. */
export function parseSpotifyArtist(v: string | null | undefined): string | null {
  if (!v) return null;
  const m = v.trim().match(/(?:open\.spotify\.com\/(?:intl-[a-z]+\/)?artist\/|spotify:artist:|^)([A-Za-z0-9]{22})(?:[/?#]|$)/);
  return m ? m[1] : null;
}

const num = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));

export async function fetchYouTube(v: string | null): Promise<PlatformMetric | null> {
  const q = parseYouTube(v);
  if (!q || !youtubeEnabled()) return null;
  const params = new URLSearchParams({ part: "statistics,snippet", key: process.env.YOUTUBE_API_KEY! });
  if ("id" in q) params.set("id", q.id);
  else params.set("forHandle", `@${q.handle}`);
  const res = await fetch(`${YT()}/channels?${params}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`youtube ${res.status}`);
  const item = (await res.json()).items?.[0];
  if (!item) return null;
  const st = item.statistics ?? {};
  return { platform: "youtube", name: item.snippet?.title ?? "YouTube", followers: st.hiddenSubscriberCount ? null : num(st.subscriberCount), views: num(st.viewCount), videos: num(st.videoCount), popularity: null, url: `https://youtube.com/channel/${item.id}` };
}

let spToken: { value: string; until: number } | null = null;
async function spotifyToken() {
  if (spToken && spToken.until > Date.now()) return spToken.value;
  const basic = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(`${SP_AUTH()}/api/token`, { method: "POST", headers: { Authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials", cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`spotify token ${res.status}`);
  const d = await res.json();
  spToken = { value: d.access_token, until: Date.now() + (Number(d.expires_in) - 60) * 1000 };
  return spToken.value;
}

export async function fetchSpotify(v: string | null): Promise<PlatformMetric | null> {
  const id = parseSpotifyArtist(v);
  if (!id || !spotifyEnabled()) return null;
  const res = await fetch(`${SP_API()}/artists/${id}`, { headers: { Authorization: `Bearer ${await spotifyToken()}` }, cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`spotify ${res.status}`);
  const a = await res.json();
  return { platform: "spotify", name: a.name ?? "Spotify", followers: num(a.followers?.total), views: null, videos: null, popularity: num(a.popularity), url: `https://open.spotify.com/artist/${id}` };
}
