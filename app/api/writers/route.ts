import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlements } from "@/lib/entitlements/server";
import { rateLimit } from "@/lib/rate-limit";
import { isWriterRole, MAX_MEMBERS } from "@/lib/writers/core";
import { people } from "@/lib/writers/server";
import { listingIncome } from "@/lib/writers/licensing";
import { composeIds } from "@/lib/compose/server";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

// GET /api/writers: my songs (owned or joined), invitations, and my plan's room limit.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const [owned, memberships, ent] = await Promise.all([
    admin.from("writer_songs").select("id, owner_id, title, genre, stage, archived, lyrics_version, updated_at").eq("owner_id", user.id).eq("archived", false).order("updated_at", { ascending: false }).limit(100),
    quiet(admin.from("writer_song_members").select("song_id, status, role, invited_by").eq("user_id", user.id).in("status", ["active", "invited"])),
    getEntitlements(user.id),
  ]);
  if (owned.error) return NextResponse.json({ ready: false, songs: [], invites: [], limit: null }, { headers: { "cache-control": "no-store" } });
  const joinedIds = memberships.map((m) => m.song_id as string);
  const joined = joinedIds.length ? await quiet(admin.from("writer_songs").select("id, owner_id, title, genre, stage, archived, lyrics_version, updated_at").in("id", joinedIds).eq("archived", false)) : [];
  // Compose Room tracks live on /compose, not in the songs list.
  const composeSet = await composeIds([...(owned.data ?? []), ...joined].map((s) => s.id as string));
  const ownedSongs = (owned.data ?? []).filter((s) => !composeSet.has(s.id as string));
  const all = [...ownedSongs, ...joined.filter((s) => !composeSet.has(s.id as string))];
  const ids = all.map((s) => s.id as string);
  const [members, sheets] = await Promise.all([
    ids.length ? quiet(admin.from("writer_song_members").select("song_id, user_id, status").in("song_id", ids).eq("status", "active")) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("writer_split_sheets").select("id, song_id, status, version").in("song_id", ids).neq("status", "superseded")) : Promise.resolve([] as Row[]),
  ]);
  const sheetIds = sheets.map((s) => s.id as string);
  const [shares, sigs] = await Promise.all([
    sheetIds.length ? quiet(admin.from("writer_split_shares").select("sheet_id, user_id").in("sheet_id", sheetIds)) : Promise.resolve([] as Row[]),
    sheetIds.length ? quiet(admin.from("writer_split_signatures").select("sheet_id, user_id").in("sheet_id", sheetIds)) : Promise.resolve([] as Row[]),
  ]);
  const listings = ids.length ? await quiet(admin.from("writer_song_listings").select("song_id, listing_id").in("song_id", ids)) : [];
  const income = await listingIncome(admin, user.id, listings.map((l) => l.listing_id as string));
  const earnedOf = (songId: string) => { const l = listings.find((x) => x.song_id === songId); return l ? income.get(l.listing_id as string) ?? { mine: 0, total: 0, sales: 0 } : null; };
  const ppl = await people([...all.map((s) => s.owner_id as string), ...members.map((m) => m.user_id as string), ...memberships.map((m) => m.invited_by as string).filter(Boolean)]);
  const songOf = (s: Row) => {
    const writersIds = [s.owner_id as string, ...members.filter((m) => m.song_id === s.id).map((m) => m.user_id as string)];
    const sh = sheets.filter((x) => x.song_id === s.id).sort((a, b) => (b.version as number) - (a.version as number))[0];
    const need = sh ? shares.filter((x) => x.sheet_id === sh.id).map((x) => x.user_id as string) : [];
    const got = sh ? sigs.filter((x) => x.sheet_id === sh.id).map((x) => x.user_id as string) : [];
    const invite = memberships.find((m) => m.song_id === s.id && m.status === "invited");
    return {
      id: s.id, title: s.title, genre: s.genre, stage: s.stage, updatedAt: s.updated_at, mine: s.owner_id === user.id, invited: !!invite,
      invitedBy: invite ? ppl.get(invite.invited_by as string)?.name ?? null : null, inviteRole: invite?.role ?? null,
      writers: writersIds.map((id) => ppl.get(id)).filter(Boolean),
      earnings: earnedOf(s.id as string),
      sheet: sh ? { status: sh.status, signed: got.length, total: need.length, needsMe: need.includes(user.id) && !got.includes(user.id) } : null,
    };
  };
  const list = all.map(songOf);
  const limit = ent.features.writer_rooms as number;
  return NextResponse.json({
    ready: true,
    songs: list.filter((s) => !s.invited),
    invites: list.filter((s) => s.invited),
    limit: Number.isFinite(limit) ? limit : null,
    owned: ownedSongs.length,
    earnedPence: [...income.values()].reduce((t, x) => t + x.mine, 0),
    sales: [...income.values()].reduce((t, x) => t + x.sales, 0),
    tier: ent.tier,
  }, { headers: { "cache-control": "no-store" } });
}

// POST /api/writers { title, genre?, bpm?, key?, role } : start a song room.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`writers-new:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many new songs. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? "").trim().slice(0, 120);
  if (!title) return NextResponse.json({ error: "Give the song a working title." }, { status: 400 });
  const role = isWriterRole(b.role) ? b.role : "composer";
  const bpm = b.bpm ? Number(b.bpm) : null;
  if (bpm !== null && !(Number.isInteger(bpm) && bpm >= 30 && bpm <= 300)) return NextResponse.json({ error: "BPM should be between 30 and 300." }, { status: 400 });

  const admin = createAdminClient();
  const { features } = await getEntitlements(user.id);
  const limit = features.writer_rooms as number;
  if (Number.isFinite(limit)) {
    const mine = await quiet(admin.from("writer_songs").select("id").eq("owner_id", user.id).eq("archived", false).limit(500));
    const composeSet = await composeIds(mine.map((s) => s.id as string));
    if (mine.length - composeSet.size >= limit) return NextResponse.json({ error: `Free members can run ${limit} songs at once. Go Pro for unlimited songs.`, upgrade: "/pro" }, { status: 402 });
  }
  const { data, error } = await admin.from("writer_songs").insert({
    owner_id: user.id, title, lyrics: "", lyrics_version: 0, stage: "writing", archived: false,
    genre: String(b.genre ?? "").trim().slice(0, 40) || null,
    bpm, song_key: String(b.key ?? "").trim().slice(0, 12) || null,
  }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "The Writers Room is being set up. Try again soon." }, { status: 503 });
  await admin.from("writer_song_notes").insert({ song_id: data.id, author_id: user.id, kind: "activity", body: `started the song as ${role}` });
  // The owner's own role is kept on the first split sheet; remember it as a note for now.
  return NextResponse.json({ id: data.id, role, maxMembers: MAX_MEMBERS });
}
