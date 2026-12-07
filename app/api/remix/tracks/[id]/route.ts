import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID, hiddenUserIds } from "@/lib/privacy/blocks";
import { people } from "@/lib/writers/server";
import { PCT_MAX, PCT_MIN, REMIX_TERMS_VERSION, STEMS_MAX, STEMS_MIN, remixSplit } from "@/lib/remix/terms";
import { hasStems, loadTrack, signed, toCards } from "@/lib/remix/server";
import { CONTEST_COLS, contestCards } from "@/lib/remix/contests";
import { intOr, signedIn, text } from "@/lib/remix/route-helpers";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;

// GET /api/remix/tracks/:id : the track page (what you see depends on whether you own it or bought the stems).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const t = await loadTrack(id);
  const isOwner = t?.owner_id === u.id;
  if (!t || (!isOwner && t.status === "draft") || (await hiddenUserIds(u.id)).includes(t.owner_id as string)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const bought = isOwner || (await hasStems(id, u.id));
  const [[card], stemsRes, subsRes, listingsRes] = await Promise.all([
    toCards([t]),
    admin.from("remix_stems").select("id, name, file_path, created_at").eq("track_id", id).order("created_at", { ascending: true }),
    admin.from("remix_submissions").select("id, remixer_id, title, genre, bpm, file_path, status, listing_id, created_at, decided_at, contest_id").eq("track_id", id).order("created_at", { ascending: false }),
    admin.from("remix_listings").select("listing_id, submission_id, remixer_id, artist_pct").eq("track_id", id),
  ]);
  const stems = (stemsRes.data ?? []).map((s) => ({ id: s.id as string, name: s.name as string, ext: String(s.file_path).split(".").pop()?.toUpperCase() ?? "" }));
  const subs = (subsRes.data ?? []) as Row[];
  const listings = (listingsRes.data ?? []) as Row[];
  const ppl = await people(subs.map((s) => s.remixer_id as string));

  // Official remixes: everyone sees them (with a link to license); earnings only for the artist / that remixer.
  const listingIds = listings.map((l) => l.listing_id as string);
  const deals = listingIds.length ? ((await admin.from("licence_deals").select("listing_id, amount_pence").in("listing_id", listingIds).eq("status", "active")).data ?? []) : [];
  const grossOf = (lid: string) => deals.filter((d) => d.listing_id === lid).reduce((s, d) => s + (Number(d.amount_pence) || 0), 0);
  const official = await Promise.all(subs.filter((s) => s.status === "approved").map(async (s) => {
    const l = listings.find((x) => x.submission_id === s.id);
    const gross = l ? grossOf(l.listing_id as string) : 0;
    const split = remixSplit(gross, Number(l?.artist_pct ?? card.artistPct));
    const mine = isOwner || s.remixer_id === u.id;
    return {
      id: s.id as string, title: s.title as string, genre: (s.genre as string) ?? null, bpm: (s.bpm as number) ?? null,
      remixer: ppl.get(s.remixer_id as string) ?? null, listingId: (l?.listing_id as string) ?? null,
      earned: mine ? (isOwner ? split.artist : split.remixer) : null,
      playUrl: await signed(s.file_path as string),
    };
  }));
  const pending = isOwner ? await Promise.all(subs.filter((s) => s.status === "pending" && !s.contest_id).map(async (s) => ({
    id: s.id as string, title: s.title as string, genre: (s.genre as string) ?? null, bpm: (s.bpm as number) ?? null,
    remixer: ppl.get(s.remixer_id as string) ?? null, createdAt: s.created_at as string, playUrl: await signed(s.file_path as string),
  }))) : [];
  const mySubs = subs.filter((s) => s.remixer_id === u.id).map((s) => ({ id: s.id as string, title: s.title as string, status: s.status as string, createdAt: s.created_at as string, contestId: (s.contest_id as string) ?? null }));

  let earnings: { stemsPence: number; remixPence: number; sales: number } | null = null;
  if (isOwner) {
    const remixPence = listings.reduce((sum, l) => sum + remixSplit(grossOf(l.listing_id as string), Number(l.artist_pct)).artist, 0);
    const { data: buys } = await admin.from("remix_purchases").select("amount_pence").eq("track_id", id).eq("status", "paid");
    earnings = { stemsPence: (buys ?? []).reduce((s, b) => s + (Number(b.amount_pence) || 0), 0), remixPence, sales: (buys ?? []).length };
  }

  // The contest running on this track (open or being judged), if any.
  const { data: cRows } = await admin.from("remix_contests").select(CONTEST_COLS).eq("track_id", id).eq("status", "live").limit(1);
  const [contest] = await contestCards(cRows ?? []);
  return NextResponse.json({
    track: card, isOwner, bought, termsVersion: REMIX_TERMS_VERSION, contest: contest ?? null,
    previewUrl: await signed(t.preview_path as string),
    stems, official, pending, mySubs, earnings,
  });
}

// PATCH /api/remix/tracks/:id { status?: "open"|"closed", stemsPricePence?, artistPct?, description? } (owner only)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const t = await loadTrack(id);
  if (!t || t.owner_id !== u.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const b = await req.json().catch(() => ({}));
  const patch: Row = { updated_at: new Date().toISOString() };
  if (b.stemsPricePence !== undefined) {
    const p = Math.round(Number(b.stemsPricePence));
    if (!(p === 0 || (p >= STEMS_MIN && p <= STEMS_MAX))) return NextResponse.json({ error: "Stems can be free, or between £1 and £500." }, { status: 400 });
    patch.stems_price_pence = p;
  }
  if (b.artistPct !== undefined) {
    const pct = intOr(b.artistPct, PCT_MIN, PCT_MAX);
    if (pct === null) return NextResponse.json({ error: "Your share must be between 10% and 90%." }, { status: 400 });
    if (pct !== t.artist_pct) {
      // Remixers who already bought the stems agreed to the old split: it can't change under them.
      const { data: sold } = await admin.from("remix_purchases").select("id").eq("track_id", id).eq("status", "paid").limit(1);
      if (sold?.length) return NextResponse.json({ error: "Someone already has the stems, so the split can't change. Close this track and open a new one instead." }, { status: 409 });
      patch.artist_pct = pct;
    }
  }
  if (b.description !== undefined) patch.description = text(b.description, 1000) || null;
  if (b.status !== undefined) {
    if (b.status !== "open" && b.status !== "closed") return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    if (b.status === "open") {
      const { data: stems } = await admin.from("remix_stems").select("id").eq("track_id", id).limit(1);
      if (!t.preview_path) return NextResponse.json({ error: "Upload a preview of the track first." }, { status: 400 });
      if (!stems?.length) return NextResponse.json({ error: "Upload at least one stem first." }, { status: 400 });
    }
    patch.status = b.status;
  }
  const { error } = await admin.from("remix_tracks").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
