import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { LICENCE_BUCKET } from "@/lib/licensing/server";
import type { CowriteFields } from "@/lib/writers/agreements";
import { activity, currentSheet, DEMO_BUCKET, people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

const MIN = 100, MAX = 500_000;
const price = (v: unknown): number | null | "bad" => { if (v === null || v === undefined || v === "") return null; const n = Math.round(Number(v)); return Number.isFinite(n) && n >= MIN && n <= MAX ? n : "bad"; };
const httpsUrl = (v: unknown) => (typeof v === "string" && /^https:\/\/\S+$/.test(v.trim()) ? v.trim().slice(0, 500) : null);

/** Ready to license: everyone signed the current split sheet AND a Co-Writing agreement built from it. */
async function readiness(songId: string) {
  const admin = createAdminClient();
  const cur = await currentSheet(songId);
  const { data: agr } = await admin.from("writer_agreements").select("id, fields, status").eq("song_id", songId).eq("template", "cowrite").eq("status", "signed").order("version", { ascending: false }).limit(1).maybeSingle();
  const sheetOk = !!cur && cur.sheet.status === "signed";
  const agrOk = !!agr && sheetOk && (agr.fields as CowriteFields).sheetVersion === cur!.sheet.version;
  return { cur, agr, sheetOk, agrOk };
}

// POST /api/writers/:id/publish { artistName, description?, demoId, prices: { creator, commercial, sync } (pence), coverUrl?, previewUrl?, confirm: true }
// Lead Writer only: lists the song on GRID Licensing. Each sale is split by the signed split sheet.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!g.a.isOwner) return NextResponse.json({ error: "Only the Lead Writer can publish the song." }, { status: 403 });
  if (!rateLimit(`writers-publish:${g.user.id}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const admin = createAdminClient();
  const { data: existing } = await admin.from("writer_song_listings").select("listing_id").eq("song_id", id).maybeSingle();
  if (existing) return NextResponse.json({ error: "This song is already on GRID Licensing." }, { status: 409 });
  const r = await readiness(id);
  if (!r.sheetOk) return NextResponse.json({ error: "Everyone needs to sign the split sheet first." }, { status: 400 });
  if (!r.agrOk) return NextResponse.json({ error: "Everyone needs to sign a Co-Writing & Split Agreement for the current split sheet first." }, { status: 400 });

  const b = await req.json().catch(() => ({}));
  const artistName = String(b.artistName ?? "").trim().slice(0, 120);
  const prices = { creator: price(b.prices?.creator), commercial: price(b.prices?.commercial), sync: price(b.prices?.sync) };
  if (!artistName) return NextResponse.json({ error: "Enter the artist name buyers will see." }, { status: 400 });
  if (Object.values(prices).includes("bad")) return NextResponse.json({ error: "Prices must be between £1 and £5,000." }, { status: 400 });
  if (Object.values(prices).every((p) => p === null)) return NextResponse.json({ error: "Set a price for at least one licence type." }, { status: 400 });
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm the recording and samples are cleared." }, { status: 400 });
  if (!UUID.test(String(b.demoId ?? ""))) return NextResponse.json({ error: "Choose the recording buyers will download." }, { status: 400 });
  const { data: demo } = await admin.from("writer_song_demos").select("id, title, file_path").eq("id", b.demoId).eq("song_id", id).maybeSingle();
  if (!demo) return NextResponse.json({ error: "Choose the recording buyers will download." }, { status: 400 });

  // Copy the chosen recording into the licensing store (buyers download it after paying).
  const dl = await admin.storage.from(DEMO_BUCKET).download(demo.file_path);
  if (dl.error || !dl.data) return NextResponse.json({ error: "Couldn't read that recording. Try another one." }, { status: 503 });
  const ext = String(demo.file_path).split(".").pop() ?? "mp3";
  const path = `${g.user.id}/writers/${id}/${randomUUID()}.${ext}`;
  const up = await admin.storage.from(LICENCE_BUCKET).upload(path, dl.data, { contentType: dl.data.type || "audio/mpeg", upsert: false });
  if (up.error) return NextResponse.json({ error: "Couldn't prepare the recording for buyers. Try again." }, { status: 503 });

  const shares = r.cur!.shares;
  const ppl = await people(shares.map((s) => s.user_id as string));
  const composer = shares.map((s) => ppl.get(s.user_id as string)?.name ?? "Writer").join(", ").slice(0, 200);
  const { data: listing, error } = await admin.from("licence_listings").insert({
    owner_id: g.user.id, track_title: String(g.a.song.title).slice(0, 120), artist_name: artistName, composer,
    genre: (g.a.song.genre as string) ?? null, description: String(b.description ?? "").trim().slice(0, 1000) || null,
    cover_url: httpsUrl(b.coverUrl), preview_url: httpsUrl(b.previewUrl),
    price_creator: prices.creator, price_commercial: prices.commercial, price_sync: prices.sync,
    rights_confirmed_at: new Date().toISOString(), status: "active",
  }).select("id").single();
  if (error || !listing) return NextResponse.json({ error: "Couldn't list the song. Try again." }, { status: 500 });
  const steps = await Promise.all([
    admin.from("licence_listing_files").insert({ listing_id: listing.id, file_path: path, file_name: `${String(g.a.song.title).replace(/[^\w\- ]+/g, "").slice(0, 80) || "track"}.${ext}` }),
    admin.from("writer_song_listings").insert({ song_id: id, listing_id: listing.id, lead_id: g.user.id }),
    admin.from("writer_listing_splits").insert({ listing_id: listing.id, song_id: id, sheet_id: r.cur!.sheet.id, agreement_id: r.agr!.id, effective_from: new Date().toISOString() }),
  ]);
  if (steps.some((s) => s.error)) {
    // Never leave a listing on sale without its split: take it off sale.
    await admin.from("licence_listings").update({ status: "paused" }).eq("id", listing.id);
    return NextResponse.json({ error: "Couldn't finish publishing. The listing was paused; try again." }, { status: 500 });
  }
  await admin.from("writer_songs").update({ stage: "licensing", updated_at: new Date().toISOString() }).eq("id", id);
  await activity(id, g.user.id, "published the song on GRID Licensing");
  for (const s of shares) if (s.user_id !== g.user.id) await notifyServer({ userId: s.user_id as string, type: "writers", title: `“${g.a.song.title}” is on GRID Licensing`, body: `You're paid ${Number(s.share_pct)}% of every licence sold.`, href: `/writers/${id}?tab=license` }).catch(() => undefined);
  return NextResponse.json({ ok: true, listingId: listing.id });
}

// PATCH /api/writers/:id/publish { prices } | { status: "active" | "paused" } : Lead Writer manages the listing.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!g.a.isOwner) return NextResponse.json({ error: "Only the Lead Writer can change the listing." }, { status: 403 });
  const admin = createAdminClient();
  const { data: wl } = await admin.from("writer_song_listings").select("listing_id").eq("song_id", id).maybeSingle();
  if (!wl) return NextResponse.json({ error: "This song isn't on GRID Licensing yet." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  if (b.prices) {
    const prices = { creator: price(b.prices.creator), commercial: price(b.prices.commercial), sync: price(b.prices.sync) };
    if (Object.values(prices).includes("bad")) return NextResponse.json({ error: "Prices must be between £1 and £5,000." }, { status: 400 });
    if (Object.values(prices).every((p) => p === null)) return NextResponse.json({ error: "Keep at least one licence type." }, { status: 400 });
    await admin.from("licence_listings").update({ price_creator: prices.creator, price_commercial: prices.commercial, price_sync: prices.sync, updated_at: new Date().toISOString() }).eq("id", wl.listing_id);
    await activity(id, g.user.id, "changed the licence prices");
    return NextResponse.json({ ok: true });
  }
  if (b.status === "paused") {
    await admin.from("licence_listings").update({ status: "paused" }).eq("id", wl.listing_id);
    await activity(id, g.user.id, "paused the licensing listing");
    return NextResponse.json({ ok: true });
  }
  if (b.status === "active") {
    const r = await readiness(id);
    if (!r.agrOk) return NextResponse.json({ error: "Everyone needs to sign the split sheet and a Co-Writing & Split Agreement for it before the song goes back on sale." }, { status: 400 });
    // If the splits changed since the last rule, future sales use the new signed sheet.
    const { data: last } = await admin.from("writer_listing_splits").select("sheet_id").eq("listing_id", wl.listing_id).order("effective_from", { ascending: false }).limit(1).maybeSingle();
    if (!last || last.sheet_id !== r.cur!.sheet.id) {
      const { error } = await admin.from("writer_listing_splits").insert({ listing_id: wl.listing_id, song_id: id, sheet_id: r.cur!.sheet.id, agreement_id: r.agr!.id, effective_from: new Date().toISOString() });
      if (error) return NextResponse.json({ error: "Couldn't update the split. Try again." }, { status: 500 });
    }
    await admin.from("licence_listings").update({ status: "active" }).eq("id", wl.listing_id);
    await activity(id, g.user.id, "put the song back on sale");
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
}
