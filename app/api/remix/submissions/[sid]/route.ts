import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { people } from "@/lib/writers/server";
import { makeOfficial, type LicencePrices } from "@/lib/remix/official";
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
  const { data: s } = await admin.from("remix_submissions").select("id, track_id, remixer_id, title, genre, file_path, status, contest_id").eq("id", sid).maybeSingle();
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const t = await loadTrack(s.track_id as string);
  if (!t || t.owner_id !== u.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (s.status !== "pending") return NextResponse.json({ error: "This remix has already been answered." }, { status: 409 });
  if (s.contest_id) return NextResponse.json({ error: "This remix is a contest entry. Pick winners on the contest page." }, { status: 409 });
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

  const made = await makeOfficial(admin, s, t, prices as LicencePrices);
  if ("error" in made) return undo(made.error);
  const listing = { id: made.listingId };
  const artist = (await people([u.id])).get(u.id)?.name ?? (t.artist_name as string);
  await notifyServer({
    userId: s.remixer_id as string, type: "remix", title: `${artist} approved your remix of ${t.title}`,
    body: `"${s.title}" is now an Official Remix on GRID Licensing. You get ${100 - Number(t.artist_pct)}% of every licence sold.`, href: `/licensing/deal/${listing.id}`,
  }).catch(() => undefined);
  return NextResponse.json({ ok: true, status: "approved", listingId: listing.id });
}
