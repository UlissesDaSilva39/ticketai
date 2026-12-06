import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { blockBetween, UUID } from "@/lib/privacy/blocks";
import { getEntitlements } from "@/lib/entitlements/server";
import { notifyServer } from "@/lib/notify-server";
import { loadBrief, pitchableSongs } from "@/lib/writers/brief-server";
import { activity, people } from "@/lib/writers/server";

// POST /api/writers/briefs/:bid/pitch { songId, demoId, message? } : pitch a song (Pro and Premium).
export async function POST(req: NextRequest, { params }: { params: Promise<{ bid: string }> }) {
  const { bid } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`writers-pitch:${user.id}`, 30, 24 * 60 * 60 * 1000).ok) return NextResponse.json({ error: "You've pitched a lot today. Try again tomorrow." }, { status: 429 });
  const b = await loadBrief(bid);
  if (!b) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (b.poster_id === user.id) return NextResponse.json({ error: "This is your own brief." }, { status: 400 });
  if (await blockBetween(user.id, b.poster_id as string)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const today = new Date().toISOString().slice(0, 10);
  if (b.status !== "open" || (b.deadline && String(b.deadline) < today)) return NextResponse.json({ error: "This brief is closed." }, { status: 400 });
  const { features } = await getEntitlements(user.id);
  if (!features.writer_brief_pitch) return NextResponse.json({ error: "Pitching to briefs is part of GRID Pro.", upgrade: "/pro" }, { status: 402 });
  const body = await req.json().catch(() => ({}));
  const songId = String(body.songId ?? ""), demoId = String(body.demoId ?? "");
  if (!UUID.test(songId)) return NextResponse.json({ error: "Choose a song." }, { status: 400 });
  const song = (await pitchableSongs(user.id)).find((s) => s.id === songId);
  if (!song) return NextResponse.json({ error: "You can pitch songs you co-wrote once everyone has signed the split sheet." }, { status: 400 });
  if (!song.demos.some((d) => d.id === demoId)) return NextResponse.json({ error: "Choose the recording to send." }, { status: 400 });
  const message = String(body.message ?? "").trim().slice(0, 1000) || null;
  const { data: dup } = await createAdminClient().from("writer_brief_pitches").select("id").eq("brief_id", bid).eq("song_id", songId).maybeSingle();
  if (dup) return NextResponse.json({ error: "This song has already been pitched to this brief." }, { status: 409 });
  const { error } = await createAdminClient().from("writer_brief_pitches").insert({ brief_id: bid, song_id: songId, demo_id: demoId, pitcher_id: user.id, message, status: "sent" });
  if (error) return NextResponse.json({ error: error.code === "23505" ? "This song has already been pitched to this brief." : "Couldn't send the pitch." }, { status: error.code === "23505" ? 409 : 500 });
  await activity(songId, user.id, `pitched the song to the brief “${b.title}”`);
  const name = (await people([user.id])).get(user.id)?.name ?? "A writer";
  await notifyServer({ userId: b.poster_id as string, type: "writers", title: `New pitch for “${b.title}”`, body: `${name} pitched “${song.title}”.`, href: `/writers/briefs/${bid}` }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
