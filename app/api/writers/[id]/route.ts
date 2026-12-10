import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { access, activity, canWork, currentSheet, DEMO_BUCKET, people, sheetHash, writers } from "@/lib/writers/server";
import { listingIncome } from "@/lib/writers/licensing";
import { TEMPLATE_NAME, type CowriteFields } from "@/lib/writers/agreements";
import { promisesFor } from "@/lib/compose/library-server";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

async function me() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

// GET /api/writers/:id : the song room (members only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const a = await access(id, user.id);
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const song = a.song;
  const { rows } = await writers(id, song.owner_id as string);
  if (!canWork(a)) {
    const ppl = await people([song.owner_id as string]);
    const mine = rows.find((r) => r.user_id === user.id);
    // An invite can carry a proposed split: show what they'd get and who else is on it.
    let proposal = null;
    if (mine?.proposal_id) {
      const { data: p } = await createAdminClient().from("writer_split_proposals").select("id, created_by, shares, status").eq("id", mine.proposal_id).maybeSingle();
      if (p && p.status === "open") {
        const shares = (p.shares ?? []) as { userId: string; role: string; pct: number }[];
        const names = await people([...shares.map((x) => x.userId), p.created_by as string]);
        proposal = {
          by: names.get(p.created_by as string)?.name ?? "A writer",
          myPct: shares.find((x) => x.userId === user.id)?.pct ?? null,
          shares: shares.map((x) => ({ id: x.userId, name: names.get(x.userId)?.name ?? "A writer", role: x.role, pct: x.pct, me: x.userId === user.id })),
          counter: mine.counter_pct !== null && mine.counter_pct !== undefined ? { pct: Number(mine.counter_pct), note: (mine.counter_note as string) ?? null } : null,
        };
      }
    }
    return NextResponse.json({ invitedOnly: true, song: { id, title: song.title, genre: song.genre }, owner: ppl.get(song.owner_id as string), role: mine?.role ?? null, proposal });
  }
  const admin = createAdminClient();
  const [agreements, wlRes] = await Promise.all([
    quiet(admin.from("writer_agreements").select("id, template, version, status, fields, created_by, created_at").eq("song_id", id).neq("status", "void").order("created_at", { ascending: false }).limit(30)),
    admin.from("writer_song_listings").select("listing_id, lead_id").eq("song_id", id).maybeSingle(),
  ]);
  const agrIds = agreements.map((x) => x.id as string);
  const [agrParties, agrSigs] = agrIds.length ? await Promise.all([
    quiet(admin.from("writer_agreement_parties").select("agreement_id, user_id").in("agreement_id", agrIds)),
    quiet(admin.from("writer_agreement_signatures").select("agreement_id, user_id").in("agreement_id", agrIds)),
  ]) : [[], []];
  const wl = wlRes.error ? null : wlRes.data;
  const { data: listingRow } = wl ? await admin.from("licence_listings").select("id, status, price_creator, price_commercial, price_sync, deals_count, artist_name").eq("id", wl.listing_id).maybeSingle() : { data: null };
  const income = wl ? (await listingIncome(admin, user.id, [wl.listing_id as string])).get(wl.listing_id as string) ?? { mine: 0, total: 0, sales: 0 } : null;
  const [notes, demos, history, cur] = await Promise.all([
    quiet(admin.from("writer_song_notes").select("id, author_id, kind, body, created_at").eq("song_id", id).order("created_at", { ascending: false }).limit(60)),
    quiet(admin.from("writer_song_demos").select("id, uploader_id, title, file_path, created_at").eq("song_id", id).order("created_at", { ascending: false }).limit(30)),
    quiet(admin.from("writer_song_lyrics_history").select("version, editor_id, created_at").eq("song_id", id).order("version", { ascending: false }).limit(20)),
    currentSheet(id),
  ]);
  const signed = demos.length ? (await admin.storage.from(DEMO_BUCKET).createSignedUrls(demos.map((d) => d.file_path as string), 3600)).data ?? [] : [];
  const ppl = await people([song.owner_id as string, ...rows.map((r) => r.user_id as string), ...notes.map((n) => n.author_id as string).filter(Boolean), ...demos.map((d) => d.uploader_id as string).filter(Boolean), ...(cur?.shares ?? []).map((s) => s.user_id as string)]);
  const hashNow = cur ? await sheetHash(song, cur.sheet, cur.shares) : null;
  // Shares promised in the Compose Room parts library / Parts wanted (empty before that SQL has run).
  const promised = await promisesFor(id).catch(() => []);
  const promisedPpl = promised.length ? await people(promised.map((x) => x.userId)) : new Map();
  return NextResponse.json({
    song: { id, title: song.title, genre: song.genre, bpm: song.bpm, key: song.song_key, lyrics: song.lyrics, lyricsVersion: song.lyrics_version, stage: song.stage, createdAt: song.created_at },
    me: { id: user.id, isOwner: a.isOwner },
    promises: promised.map((x) => ({ id: x.userId, name: promisedPpl.get(x.userId)?.name ?? "A composer", pct: x.pct, source: x.source })),
    owner: ppl.get(song.owner_id as string),
    members: rows.filter((r) => r.status === "active" || r.status === "invited").map((r) => ({ ...ppl.get(r.user_id as string), role: r.role, status: r.status })),
    notes: notes.map((n) => ({ id: n.id, kind: n.kind, body: n.body, at: n.created_at, author: n.author_id ? ppl.get(n.author_id as string) ?? null : null })),
    demos: demos.map((d, i) => ({ id: d.id, title: d.title, at: d.created_at, by: d.uploader_id ? ppl.get(d.uploader_id as string)?.name ?? null : null, url: signed[i]?.signedUrl ?? null })),
    lyricsHistory: history.map((h) => ({ version: h.version, at: h.created_at, by: h.editor_id ? ppl.get(h.editor_id as string)?.name ?? null : null })),
    agreements: agreements.map((x) => ({
      id: x.id, template: x.template, name: TEMPLATE_NAME[x.template as "cowrite"], version: x.version, status: x.status, mine: x.created_by === user.id,
      sheetVersion: x.template === "cowrite" ? (x.fields as CowriteFields).sheetVersion : null,
      parties: agrParties.filter((p) => p.agreement_id === x.id).length, signed: agrSigs.filter((p) => p.agreement_id === x.id).length,
      needsMe: x.status === "pending" && agrParties.some((p) => p.agreement_id === x.id && p.user_id === user.id) && !agrSigs.some((p) => p.agreement_id === x.id && p.user_id === user.id),
    })),
    listing: listingRow ? { id: listingRow.id, status: listingRow.status, artistName: listingRow.artist_name, prices: { creator: listingRow.price_creator, commercial: listingRow.price_commercial, sync: listingRow.price_sync }, sales: income?.sales ?? 0, myEarnedPence: income?.mine ?? 0, totalPence: income?.total ?? 0, leadId: wl!.lead_id } : null,
    sheet: cur ? {
      id: cur.sheet.id, version: cur.sheet.version, status: cur.sheet.status, masterNote: cur.sheet.master_note, createdAt: cur.sheet.created_at, lockedAt: cur.sheet.locked_at,
      shares: cur.shares.map((s) => {
        const sig = cur.sigs.find((g) => g.user_id === s.user_id);
        return { ...ppl.get(s.user_id as string), role: s.role, pct: Number(s.share_pct), pro: s.pro, ipi: s.ipi, signedAt: sig && sig.sheet_hash === hashNow ? sig.signed_at : null, typedName: sig && sig.sheet_hash === hashNow ? sig.typed_name : null };
      }),
    } : null,
  }, { headers: { "cache-control": "no-store" } });
}

// PATCH /api/writers/:id { lyrics, baseVersion } or owner-only { title, genre, bpm, key, archived }.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const a = await access(id, user.id);
  if (!canWork(a)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`writers-edit:${user.id}`, 120, 10 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const song = a!.song;

  if (typeof b.lyrics === "string") {
    const lyrics = b.lyrics.slice(0, 20000);
    const base = Number(b.baseVersion);
    if (base !== song.lyrics_version) return NextResponse.json({ error: "Someone else saved the lyrics while you were editing. Copy your changes, reload, and try again.", conflict: true, current: { lyrics: song.lyrics, version: song.lyrics_version } }, { status: 409 });
    const next = (song.lyrics_version as number) + 1;
    const { data: upd, error } = await admin.from("writer_songs").update({ lyrics, lyrics_version: next, updated_at: new Date().toISOString() }).eq("id", id).eq("lyrics_version", base).select("id");
    if (error || !upd?.length) return NextResponse.json({ error: "Someone else saved the lyrics first. Reload and try again.", conflict: true }, { status: 409 });
    await admin.from("writer_song_lyrics_history").insert({ song_id: id, version: next, editor_id: user.id, lyrics });
    await activity(id, user.id, `saved lyrics v${next}`);
    return NextResponse.json({ ok: true, version: next });
  }

  if (!a!.isOwner) return NextResponse.json({ error: "Only the person who started the song can change its details." }, { status: 403 });
  const upd: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof b.title === "string") { const t = b.title.trim().slice(0, 120); if (!t) return NextResponse.json({ error: "Title can't be empty." }, { status: 400 }); upd.title = t; }
  if (typeof b.genre === "string") upd.genre = b.genre.trim().slice(0, 40) || null;
  if (typeof b.key === "string") upd.song_key = b.key.trim().slice(0, 12) || null;
  if (b.bpm !== undefined) { const n = b.bpm === null || b.bpm === "" ? null : Number(b.bpm); if (n !== null && !(Number.isInteger(n) && n >= 30 && n <= 300)) return NextResponse.json({ error: "BPM should be between 30 and 300." }, { status: 400 }); upd.bpm = n; }
  if (typeof b.archived === "boolean") upd.archived = b.archived;
  const { error } = await admin.from("writer_songs").update(upd).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
