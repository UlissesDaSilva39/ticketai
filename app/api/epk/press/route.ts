import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_HIGHLIGHTS, MAX_PHOTOS, cleanContact, cleanTravels, cleanVenues, httpsUrl } from "@/lib/epk/core";
import { refreshPublicUser } from "@/lib/cache/public-pages";

// PATCH /api/epk/press { highlights: [{ text, url? }], photos: [url], riderUrl, venues?, contact?, travels?, available? } : the artist's own press kit extras.
export async function PATCH(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`epk-press:${user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const rawH = Array.isArray(b.highlights) ? b.highlights : [];
  const rawP = Array.isArray(b.photos) ? b.photos : [];
  if (rawH.length > MAX_HIGHLIGHTS || rawP.length > MAX_PHOTOS) return NextResponse.json({ error: `Up to ${MAX_HIGHLIGHTS} highlights and ${MAX_PHOTOS} photos.` }, { status: 400 });
  const highlights = [];
  for (const h of rawH) {
    const text = String(h?.text ?? "").trim().replace(/\s+/g, " ").slice(0, 200);
    if (!text) continue;
    const url = h?.url ? httpsUrl(h.url) : null;
    if (h?.url && !url) return NextResponse.json({ error: "Highlight links must start with https://" }, { status: 400 });
    highlights.push({ text, url });
  }
  const photos: string[] = [];
  for (const p of rawP) { const u = httpsUrl(p); if (!u) return NextResponse.json({ error: "Photo links must start with https://" }, { status: 400 }); photos.push(u); }
  const riderUrl = b.riderUrl ? httpsUrl(b.riderUrl) : null;
  if (b.riderUrl && !riderUrl) return NextResponse.json({ error: "The tech rider link must start with https://" }, { status: 400 });
  // Booking one-sheet fields (only saved when sent).
  const booking: Record<string, unknown> = {};
  if ("venues" in b) booking.venues = cleanVenues(b.venues);
  if ("contact" in b) { const c = cleanContact(b.contact); if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 }); booking.booking_contact = c.value; }
  if ("travels" in b) booking.travels = cleanTravels(b.travels);
  if ("available" in b) booking.available = b.available !== false;
  const admin = createAdminClient();
  const base = { user_id: user.id, highlights, photos, rider_url: riderUrl, updated_at: new Date().toISOString() };
  let { error } = await admin.from("epk_press").upsert({ ...base, ...booking }, { onConflict: "user_id" });
  let partial = false;
  // The booking columns aren't in the database yet: save the rest so nothing is lost.
  if (error && Object.keys(booking).length && ["42703", "PGRST204"].includes(String((error as { code?: string }).code))) {
    ({ error } = await admin.from("epk_press").upsert(base, { onConflict: "user_id" }));
    partial = !error;
  }
  if (error) return NextResponse.json({ error: "Your press kit is being set up. Try again soon." }, { status: 503 });
  // Visitors see the new press kit straight away.
  const { data: me } = await admin.from("profiles").select("username").eq("id", user.id).maybeSingle();
  refreshPublicUser((me as { username?: string } | null)?.username);
  return NextResponse.json(partial ? { ok: true, partial: true, note: "Saved your press. Venues, booking contact and availability will be saved once GRID finishes an update." } : { ok: true });
}
