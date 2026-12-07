import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlements } from "@/lib/entitlements/server";
import { rateLimit } from "@/lib/rate-limit";
import { isWriterRole, MAX_MEMBERS } from "@/lib/writers/core";
import { people } from "@/lib/writers/server";
import { composeIds } from "@/lib/compose/server";
import { cleanWanted, isMeter } from "@/lib/compose/core";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
const COLS = "id, owner_id, title, genre, bpm, song_key, stage, updated_at";

// GET /api/compose: my compose tracks (owned or joined), invitations, and my plan's track limit.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const ready = !(await admin.from("compose_tracks").select("song_id", { head: true, count: "exact" }).limit(1)).error;
  const [owned, memberships, ent] = await Promise.all([
    quiet(admin.from("writer_songs").select(COLS).eq("owner_id", user.id).eq("archived", false).order("updated_at", { ascending: false }).limit(200)),
    quiet(admin.from("writer_song_members").select("song_id, status, role, invited_by").eq("user_id", user.id).in("status", ["active", "invited"])),
    getEntitlements(user.id),
  ]);
  const joined = memberships.length ? await quiet(admin.from("writer_songs").select(COLS).in("id", memberships.map((m) => m.song_id as string)).eq("archived", false)) : [];
  const compose = await composeIds([...owned, ...joined].map((s) => s.id as string));
  const all = [...owned, ...joined].filter((s) => compose.has(s.id as string));
  const ids = all.map((s) => s.id as string);
  const [tracks, parts, members, sheets] = await Promise.all([
    ids.length ? quiet(admin.from("compose_tracks").select("song_id, meter, parts_wanted").in("song_id", ids)) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("compose_parts").select("song_id, part").in("song_id", ids).eq("is_current", true).eq("removed", false)) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("writer_song_members").select("song_id, user_id").in("song_id", ids).eq("status", "active")) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("writer_split_sheets").select("id, song_id, status, version").in("song_id", ids).neq("status", "superseded")) : Promise.resolve([] as Row[]),
  ]);
  const sheetIds = sheets.map((s) => s.id as string);
  const [shares, sigs] = await Promise.all([
    sheetIds.length ? quiet(admin.from("writer_split_shares").select("sheet_id, user_id").in("sheet_id", sheetIds)) : Promise.resolve([] as Row[]),
    sheetIds.length ? quiet(admin.from("writer_split_signatures").select("sheet_id, user_id").in("sheet_id", sheetIds)) : Promise.resolve([] as Row[]),
  ]);
  const ppl = await people([...all.map((s) => s.owner_id as string), ...members.map((m) => m.user_id as string), ...memberships.map((m) => m.invited_by as string).filter(Boolean)]);
  const list = all.map((s) => {
    const t = tracks.find((x) => x.song_id === s.id);
    const sh = sheets.filter((x) => x.song_id === s.id).sort((a, b) => (b.version as number) - (a.version as number))[0];
    const need = sh ? shares.filter((x) => x.sheet_id === sh.id).map((x) => x.user_id as string) : [];
    const got = sh ? sigs.filter((x) => x.sheet_id === sh.id).map((x) => x.user_id as string) : [];
    const invite = memberships.find((m) => m.song_id === s.id && m.status === "invited");
    return {
      id: s.id, title: s.title, genre: s.genre, bpm: s.bpm ?? null, key: s.song_key ?? null, meter: Number(t?.meter) || 4, stage: s.stage, updatedAt: s.updated_at,
      mine: s.owner_id === user.id, invited: !!invite, invitedBy: invite ? ppl.get(invite.invited_by as string)?.name ?? null : null, inviteRole: invite?.role ?? null,
      writers: [s.owner_id as string, ...members.filter((m) => m.song_id === s.id).map((m) => m.user_id as string)].map((id) => ppl.get(id)).filter(Boolean),
      parts: [...new Set(parts.filter((p) => p.song_id === s.id).map((p) => p.part as string))],
      wanted: (t?.parts_wanted as string[]) ?? [],
      sheet: sh ? { status: sh.status, signed: got.length, total: need.length, needsMe: need.includes(user.id) && !got.includes(user.id) } : null,
    };
  });
  const limit = ent.features.writer_rooms as number;
  return NextResponse.json({
    ready, tracks: list.filter((s) => !s.invited), invites: list.filter((s) => s.invited),
    limit: Number.isFinite(limit) ? limit : null, owned: list.filter((s) => s.mine).length, tier: ent.tier,
  }, { headers: { "cache-control": "no-store" } });
}

// POST /api/compose { title, genre?, bpm, key?, meter?, role?, wanted? } : start a compose track.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`compose-new:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many new tracks. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? "").trim().slice(0, 120);
  if (!title) return NextResponse.json({ error: "Give the track a working title." }, { status: 400 });
  const bpm = Number(b.bpm);
  if (!(Number.isInteger(bpm) && bpm >= 30 && bpm <= 300)) return NextResponse.json({ error: "Set the tempo (30 to 300 BPM) so parts line up on the bars." }, { status: 400 });
  const meter = b.meter === undefined ? 4 : Number(b.meter);
  if (!isMeter(meter)) return NextResponse.json({ error: "Choose beats per bar (for example 4 for 4/4)." }, { status: 400 });
  const role = isWriterRole(b.role) ? b.role : "composer";

  const admin = createAdminClient();
  if ((await admin.from("compose_tracks").select("song_id", { head: true, count: "exact" }).limit(1)).error) return NextResponse.json({ error: "The Compose Room is being set up. Try again soon." }, { status: 503 });
  const { features } = await getEntitlements(user.id);
  const limit = features.writer_rooms as number;
  if (Number.isFinite(limit)) {
    const mine = await quiet(admin.from("writer_songs").select("id").eq("owner_id", user.id).eq("archived", false).limit(500));
    const n = (await composeIds(mine.map((s) => s.id as string))).size;
    if (n >= limit) return NextResponse.json({ error: `Free members can run ${limit} tracks at once. Go Pro for unlimited tracks.`, upgrade: "/pro" }, { status: 402 });
  }
  const { data, error } = await admin.from("writer_songs").insert({
    owner_id: user.id, title, lyrics: "", lyrics_version: 0, stage: "writing", archived: false,
    genre: String(b.genre ?? "").trim().slice(0, 40) || null, bpm, song_key: String(b.key ?? "").trim().slice(0, 12) || null,
  }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "The Compose Room is being set up. Try again soon." }, { status: 503 });
  const t = await admin.from("compose_tracks").insert({ song_id: data.id, meter, parts_wanted: cleanWanted(b.wanted) });
  if (t.error) {
    await admin.from("writer_songs").delete().eq("id", data.id).eq("owner_id", user.id);
    return NextResponse.json({ error: "The Compose Room is being set up. Try again soon." }, { status: 503 });
  }
  await admin.from("writer_song_notes").insert({ song_id: data.id, author_id: user.id, kind: "activity", body: `started the track as ${role}` });
  return NextResponse.json({ id: data.id, role, maxMembers: MAX_MEMBERS });
}
