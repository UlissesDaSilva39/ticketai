import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { LICENCE_BUCKET } from "@/lib/licensing/server";
import { people } from "@/lib/writers/server";
import { REMIX_BUCKET } from "@/lib/remix/terms";
import { loadTrack } from "@/lib/remix/server";
import { signedIn } from "@/lib/remix/route-helpers";

const MIN = 100, MAX = 500_000;
const price = (v: unknown, dflt: number | null): number | null | "bad" => {
  if (v === undefined) return dflt;
  if (v === null || v === "") return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= MIN && n <= MAX ? n : "bad";
};

// PATCH /api/remix/submissions/:sid { action: "approve"|"decline", prices?: { creator, commercial, sync } (pence) }
// The original artist decides. Approving makes it an Official Remix on GRID Licensing,
// where every sale is split automatically between the artist and the remixer.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ sid: string }> }) {
  const { sid } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(sid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`remix-decide:${u.id}`, 60, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const admin = createAdminClient();
  const { data: s } = await admin.from("remix_submissions").select("id, track_id, remixer_id, title, genre, file_path, status").eq("id", sid).maybeSingle();
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const t = await loadTrack(s.track_id as string);
  if (!t || t.owner_id !== u.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (s.status !== "pending") return NextResponse.json({ error: "This remix has already been answered." }, { status: 409 });
  const b = await req.json().catch(() => ({}));
  const now = new Date().toISOString();

  if (b.action === "decline") {
    const { data: done } = await admin.from("remix_submissions").update({ status: "declined", decided_at: now }).eq("id", sid).eq("status", "pending").select("id").maybeSingle();
    if (!done) return NextResponse.json({ error: "This remix has already been answered." }, { status: 409 });
    await notifyServer({ userId: s.remixer_id as string, type: "remix", title: `Your remix of ${t.title} wasn't approved`, body: `"${s.title}" stays private. You can send another remix.`, href: `/remix/track/${t.id}` }).catch(() => undefined);
    return NextResponse.json({ ok: true, status: "declined" });
  }
  if (b.action !== "approve") return NextResponse.json({ error: "Choose approve or decline." }, { status: 400 });

  const prices = { creator: price(b.prices?.creator, 2900), commercial: price(b.prices?.commercial, 9900), sync: price(b.prices?.sync, null) };
  if (Object.values(prices).includes("bad")) return NextResponse.json({ error: "Licence prices must be between £1 and £5,000." }, { status: 400 });
  if (Object.values(prices).every((p) => p === null)) return NextResponse.json({ error: "Set a price for at least one licence type." }, { status: 400 });

  // Claim it first so two clicks can't make two listings.
  const { data: claimed } = await admin.from("remix_submissions").update({ status: "approved", decided_at: now }).eq("id", sid).eq("status", "pending").select("id").maybeSingle();
  if (!claimed) return NextResponse.json({ error: "This remix has already been answered." }, { status: 409 });
  const undo = async (msg: string) => {
    await admin.from("remix_submissions").update({ status: "pending", decided_at: null }).eq("id", sid);
    return NextResponse.json({ error: msg }, { status: 503 });
  };

  // Copy the remix into the licensing store (licensees download it after paying).
  const dl = await admin.storage.from(REMIX_BUCKET).download(s.file_path as string);
  if (dl.error || !dl.data) return undo("Couldn't read the remix file. Try again.");
  const ext = String(s.file_path).split(".").pop() ?? "mp3";
  const path = `${u.id}/remix/${t.id}/${randomUUID()}.${ext}`;
  const up = await admin.storage.from(LICENCE_BUCKET).upload(path, dl.data, { contentType: dl.data.type || "audio/mpeg", upsert: false });
  if (up.error) return undo("Couldn't prepare the remix for licensing. Try again.");

  const ppl = await people([u.id, s.remixer_id as string]);
  const artist = ppl.get(u.id)?.name ?? (t.artist_name as string);
  const remixer = ppl.get(s.remixer_id as string)?.name ?? "Remixer";
  const { data: listing, error } = await admin.from("licence_listings").insert({
    owner_id: u.id, track_title: String(s.title).slice(0, 120), artist_name: `${t.artist_name} × ${remixer}`.slice(0, 120),
    composer: `${artist} (original), ${remixer} (remix)`.slice(0, 200), genre: (s.genre as string) ?? (t.genre as string) ?? null,
    description: `Official remix of "${t.title}", approved by ${t.artist_name} on GRID Remix.`.slice(0, 1000), cover_url: (t.cover_url as string) ?? null,
    price_creator: prices.creator, price_commercial: prices.commercial, price_sync: prices.sync,
    rights_confirmed_at: now, status: "active", deals_count: 0, created_at: now, updated_at: now,
  }).select("id").single();
  if (error || !listing) return undo("Couldn't list the remix. Try again.");
  const steps = await Promise.all([
    admin.from("licence_listing_files").insert({ listing_id: listing.id, file_path: path, file_name: `${String(s.title).replace(/[^\w\- ()]+/g, "").slice(0, 80) || "remix"}.${ext}` }),
    admin.from("remix_listings").insert({ listing_id: listing.id, submission_id: sid, track_id: t.id, artist_id: u.id, remixer_id: s.remixer_id, artist_pct: t.artist_pct, created_at: now }),
    admin.from("remix_submissions").update({ listing_id: listing.id }).eq("id", sid),
  ]);
  if (steps.some((x) => x.error)) {
    // Never leave a remix on sale without its split.
    await admin.from("licence_listings").update({ status: "paused" }).eq("id", listing.id);
    return undo("Couldn't finish approving. Try again.");
  }
  await notifyServer({
    userId: s.remixer_id as string, type: "remix", title: `${artist} approved your remix of ${t.title}`,
    body: `"${s.title}" is now an Official Remix on GRID Licensing. You get ${100 - Number(t.artist_pct)}% of every licence sold.`, href: `/licensing/deal/${listing.id}`,
  }).catch(() => undefined);
  return NextResponse.json({ ok: true, status: "approved", listingId: listing.id });
}
