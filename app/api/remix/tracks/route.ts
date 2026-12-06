import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { PCT_MAX, PCT_MIN, STEMS_MAX, STEMS_MIN } from "@/lib/remix/terms";
import { TRACK_COLS, toCards } from "@/lib/remix/server";
import { intOr, signedIn, text } from "@/lib/remix/route-helpers";

export const dynamic = "force-dynamic";

// GET /api/remix/tracks?genre=&free=1&mine=1 : tracks open for remixes (or all of mine).
export async function GET(req: NextRequest) {
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  const sp = req.nextUrl.searchParams;
  const admin = createAdminClient();
  let q = admin.from("remix_tracks").select(TRACK_COLS);
  if (sp.get("mine") === "1") q = q.eq("owner_id", u.id);
  else {
    q = q.eq("status", "open");
    const genre = text(sp.get("genre"), 40);
    if (genre) q = q.eq("genre", genre);
    if (sp.get("free") === "1") q = q.eq("stems_price_pence", 0);
  }
  const { data, error } = await q.order("created_at", { ascending: false }).limit(60);
  if (error) return NextResponse.json({ tracks: [] });
  const hidden = new Set(await hiddenUserIds(u.id));
  return NextResponse.json({ tracks: await toCards((data ?? []).filter((r) => !hidden.has(r.owner_id as string))) });
}

// POST /api/remix/tracks { title, artistName, genre?, bpm?, key?, description?, stemsPricePence, artistPct }
// Creates a draft; the owner then uploads the preview and stems and opens it.
export async function POST(req: NextRequest) {
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!rateLimit(`remix-create:${u.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const title = text(b.title, 120), artistName = text(b.artistName, 120);
  if (!title) return NextResponse.json({ error: "Give your track a title." }, { status: 400 });
  if (!artistName) return NextResponse.json({ error: "Enter the artist name remixers will see." }, { status: 400 });
  const price = Math.round(Number(b.stemsPricePence ?? 0));
  if (!(price === 0 || (price >= STEMS_MIN && price <= STEMS_MAX))) return NextResponse.json({ error: "Stems can be free, or between £1 and £500." }, { status: 400 });
  const pct = intOr(b.artistPct, PCT_MIN, PCT_MAX);
  if (pct === null) return NextResponse.json({ error: "Your share must be between 10% and 90%." }, { status: 400 });
  const bpm = b.bpm === "" || b.bpm == null ? null : intOr(b.bpm, 30, 300);
  if (b.bpm !== "" && b.bpm != null && bpm === null) return NextResponse.json({ error: "BPM must be between 30 and 300." }, { status: 400 });
  const cover = typeof b.coverUrl === "string" && /^https:\/\/\S+$/.test(b.coverUrl.trim()) ? b.coverUrl.trim().slice(0, 500) : null;
  const { data, error } = await createAdminClient().from("remix_tracks").insert({
    owner_id: u.id, title, artist_name: artistName, genre: text(b.genre, 40) || null, bpm, song_key: text(b.key, 12) || null,
    description: text(b.description, 1000) || null, cover_url: cover, stems_price_pence: price, artist_pct: pct, status: "draft",
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Remix is being set up. Try again soon." }, { status: 503 });
  return NextResponse.json({ id: data.id });
}
