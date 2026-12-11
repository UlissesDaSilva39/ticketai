import { NextRequest, NextResponse } from "next/server";
import { dbFailure } from "@/lib/security/api-error";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { isCategory, type Package } from "@/lib/services/catalog";
import { validateListing } from "@/lib/services/validate";
import { LISTING_CARD_COLS, badgesFor, fromPrice, responseHours, sellersById } from "@/lib/services/server";
import { promotedIds } from "@/lib/promote/server";

export const dynamic = "force-dynamic";

// GET /api/services?category=dj&q=&city=&genre=&max=&mode=&sort=
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const admin = createAdminClient();
  let q = admin.from("service_listings").select(LISTING_CARD_COLS).eq("status", "active").limit(120);
  const category = sp.get("category");
  if (isCategory(category)) q = q.eq("category", category);
  const genre = sp.get("genre");
  if (genre) q = q.contains("genres", [genre.slice(0, 30)]);
  const specialty = sp.get("specialty");
  if (specialty) q = q.eq("specialty", specialty.slice(0, 40));
  const mode = sp.get("mode");
  if (mode === "remote") q = q.in("mode", ["remote", "both"]);
  if (mode === "onsite") q = q.in("mode", ["onsite", "both"]);
  q = q.order(sp.get("sort") === "rating" ? "rating_avg" : "created_at", { ascending: false });
  const { data, error } = await q;
  if (error) return NextResponse.json({ listings: [], setupPending: true });

  const words = (sp.get("q") ?? "").toLowerCase().slice(0, 60).split(/\s+/).filter(Boolean);
  const city = (sp.get("city") ?? "").toLowerCase().trim().slice(0, 60);
  const max = Number(sp.get("max")) || 0;
  let rows = (data ?? []).filter((r) => {
    const hay = `${r.title} ${r.specialty} ${(r.genres ?? []).join(" ")} ${r.city ?? ""}`.toLowerCase();
    if (words.length && !words.every((w) => hay.includes(w))) return false;
    if (city && !(r.city ?? "").toLowerCase().includes(city) && r.mode === "onsite") return false;
    if (max && fromPrice(r.packages as Package[]) > max * 100) return false;
    return true;
  });
  if (sp.get("sort") === "price") rows = rows.sort((a, b) => fromPrice(a.packages as Package[]) - fromPrice(b.packages as Package[]));

  // Boosted listings first, with a Promoted label.
  const boosted = new Set(await promotedIds("service"));
  rows = [...rows.filter((r) => boosted.has(r.id)), ...rows.filter((r) => !boosted.has(r.id))];
  const [sellers, speed] = await Promise.all([sellersById(rows.map((r) => r.seller_id)), responseHours(rows.map((r) => r.seller_id))]);
  return NextResponse.json({
    listings: rows.map((r) => ({
      id: r.id,
      category: r.category,
      specialty: r.specialty,
      title: r.title,
      genres: r.genres,
      mode: r.mode,
      city: r.city,
      coverUrl: r.cover_url,
      fromPence: fromPrice(r.packages as Package[]),
      rating: Number(r.rating_avg),
      ratingCount: r.rating_count,
      ordersCompleted: r.orders_completed,
      badges: badgesFor(r, speed.get(r.seller_id)),
      promoted: boosted.has(r.id),
      seller: sellers.get(r.seller_id) ?? null,
    })),
  });
}

// POST /api/services: create a listing.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to sell a service." }, { status: 401 });
  if (!rateLimit(`service-create:${user.id}`, 10, 24 * 60 * 60 * 1000).ok) return NextResponse.json({ error: "You've created a lot of listings today. Try again tomorrow." }, { status: 429 });
  const v = validateListing(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const admin = createAdminClient();
  const { count } = await admin.from("service_listings").select("id", { count: "exact", head: true }).eq("seller_id", user.id).neq("status", "deleted");
  if ((count ?? 0) >= 20) return NextResponse.json({ error: "You can have up to 20 service listings." }, { status: 400 });
  const { data, error } = await admin.from("service_listings").insert({ ...v.row, seller_id: user.id }).select("id").single();
  if (error || !data) {
    const f = dbFailure(error, "POST /api/services", "Couldn't save your service. Please try again.");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
  return NextResponse.json({ id: data.id });
}
