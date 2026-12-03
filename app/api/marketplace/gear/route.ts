import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { CONDITIONS, departmentById, milesBetween, postcodeArea, validateGear } from "@/lib/gear/catalog";
import { locateArea } from "@/lib/gear/geo";
import { GEAR_COLUMNS, photoPrefix, sellerName, type GearRow } from "@/lib/gear/server";
import { promotedIds } from "@/lib/promote/server";
import { alertSavedSearches } from "@/lib/gear/notify";

export const dynamic = "force-dynamic";

const SORTS: Record<string, { col: string; asc: boolean }> = { new: { col: "created_at", asc: false }, price_asc: { col: "price_pence", asc: true }, price_desc: { col: "price_pence", asc: false } };

// GET /api/marketplace/gear?dept=dj&cat=turntables&q=technics&cond=mint,excellent&min=100&max=2000
//   &delivery=1&near=E8&radius=25&shops=1&offers=1&sort=new|price_asc|price_desc|near
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const admin = createAdminClient();
  const dept = departmentById(sp.get("dept"));
  const cat = dept?.categories.find((c) => c.id === sp.get("cat"))?.id ?? null;
  const q = (sp.get("q") ?? "").replace(/[^\p{L}\p{N} .\-&']/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const conds = (sp.get("cond") ?? "").split(",").filter((c) => CONDITIONS.some((x) => x.id === c));
  const min = Number(sp.get("min")) || 0, max = Number(sp.get("max")) || 0;
  const near = postcodeArea(sp.get("near"));
  const radius = Math.min(200, Math.max(1, Number(sp.get("radius")) || 25));
  const sort = sp.get("sort") ?? "new";

  let query = admin.from("marketplace_listings").select(GEAR_COLUMNS).eq("kind", "gear").eq("status", "active").gt("quantity", 0);
  if (dept) query = query.eq("department", dept.id);
  if (cat) query = query.eq("category", cat);
  if (conds.length) query = query.in("condition", conds);
  if (min > 0) query = query.gte("price_pence", Math.round(min * 100));
  if (max > 0) query = query.lte("price_pence", Math.round(max * 100));
  if (sp.get("delivery") === "1" && !near) query = query.not("shipping_pence", "is", null);
  if (sp.get("shops") === "1") query = query.eq("seller_type", "business");
  if (sp.get("offers") === "1") query = query.eq("accepts_offers", true);
  if (sp.get("free") === "1") query = query.eq("shipping_pence", 0);
  if (sp.get("drops") === "1") query = query.not("original_price_pence", "is", null);
  if (q) {
    const like = `%${q.replace(/[%_,()]/g, " ")}%`;
    query = query.or(`title.ilike.${like},brand.ilike.${like},model.ilike.${like}`);
  }
  const s = SORTS[sort] ?? SORTS.new;
  const { data, error } = await query.order(s.col, { ascending: s.asc }).limit(300);
  if (error) return NextResponse.json({ error: "Gear isn't available yet." }, { status: 503 });
  let rows = (data ?? []) as unknown as GearRow[];
  if (sp.get("drops") === "1") rows = rows.filter((r) => r.original_price_pence !== null && r.original_price_pence > r.price_pence);

  // "Delivery, or collection near me": keep delivery items, plus collection items within the radius.
  let origin: { lat: number; lng: number; place: string | null } | null = null;
  const distance = new Map<string, number>();
  if (near) {
    origin = await locateArea(near);
    if (origin) {
      for (const r of rows) if (r.lat != null && r.lng != null) distance.set(r.id, milesBetween(origin, { lat: r.lat, lng: r.lng }));
      const wantDelivery = sp.get("delivery") !== "0";
      rows = rows.filter((r) => (wantDelivery && r.shipping_pence !== null) || (r.collection && (distance.get(r.id) ?? Infinity) <= radius));
      if (sort === "near") rows.sort((a, b) => (distance.get(a.id) ?? 9e9) - (distance.get(b.id) ?? 9e9));
    }
  }

  // Boosted gear first (paid promotion), clearly labelled.
  const boosted = new Set(await promotedIds("listing").catch(() => [] as string[]));
  if (sort === "new") rows.sort((a, b) => Number(boosted.has(b.id)) - Number(boosted.has(a.id)));
  rows = rows.slice(0, 60);

  const ids = rows.map((r) => r.id);
  const sellerIds = [...new Set(rows.map((r) => r.seller_id))];
  const [{ data: photos }, { data: sellers }, facetsRes] = await Promise.all([
    ids.length ? admin.from("marketplace_listing_photos").select("listing_id, url, position").in("listing_id", ids).order("position") : Promise.resolve({ data: [] }),
    sellerIds.length ? admin.from("profiles").select("id, full_name, username").in("id", sellerIds) : Promise.resolve({ data: [] }),
    dept ? admin.from("marketplace_listings").select("category").eq("kind", "gear").eq("status", "active").gt("quantity", 0).eq("department", dept.id).limit(5000) : admin.from("marketplace_listings").select("department").eq("kind", "gear").eq("status", "active").gt("quantity", 0).limit(5000),
  ]);
  const firstPhoto = new Map<string, string>();
  for (const p of (photos ?? []) as { listing_id: string; url: string }[]) if (!firstPhoto.has(p.listing_id)) firstPhoto.set(p.listing_id, p.url);
  const sellerById = new Map((sellers ?? []).map((p) => [p.id as string, p as { full_name: string | null; username: string | null }]));
  const facets: Record<string, number> = {};
  for (const f of (facetsRes.data ?? []) as Record<string, string>[]) {
    const k = dept ? f.category : f.department;
    facets[k] = (facets[k] ?? 0) + 1;
  }

  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  const savedIds = new Set<string>();
  if (user && ids.length) {
    const { data: sv } = await admin.from("marketplace_saves").select("listing_id").eq("user_id", user.id).in("listing_id", ids);
    for (const x of sv ?? []) savedIds.add(x.listing_id as string);
  }
  return NextResponse.json({
    near: near && origin ? { area: near, place: origin.place } : near ? { area: near, place: null, unknown: true } : null,
    facets,
    listings: rows.map((r) => ({
      id: r.id, title: r.title, pricePence: r.price_pence, wasPence: r.original_price_pence && r.original_price_pence > r.price_pence ? r.original_price_pence : null,
      department: r.department, category: r.category, brand: r.brand, model: r.model, year: r.year, condition: r.condition, sellerType: r.seller_type,
      acceptsOffers: r.accepts_offers, shippingPence: r.shipping_pence, collection: r.collection, location: r.location, postcodeArea: r.postcode_area,
      miles: distance.has(r.id) ? Math.round(distance.get(r.id)!) : null, photo: firstPhoto.get(r.id) ?? null, promoted: boosted.has(r.id),
      returnsDays: r.returns_days, seller: { id: r.seller_id, name: sellerName(sellerById.get(r.seller_id)) }, mine: user?.id === r.seller_id, saved: savedIds.has(r.id),
      createdAt: r.created_at,
    })),
  });
}

// POST /api/marketplace/gear: list gear for sale (signed-in members).
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to sell on GRID." }, { status: 401 });
  if (!rateLimit(`gear-list:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "You've listed a lot of gear. Try again in an hour." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const v = validateGear(b, photoPrefix());
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const g = v.value;
  if (b.confirm_own !== true) return NextResponse.json({ error: "Please confirm the gear is yours to sell and the photos are of the actual item." }, { status: 400 });

  const geo = g.postcode_area ? await locateArea(g.postcode_area) : null;
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("marketplace_listings")
    .insert({
      seller_id: user.id, kind: "gear", title: g.title, description: g.description, price_pence: g.price_pence, pay_what_you_want: false,
      cover_url: g.photos[0], department: g.department, category: g.category, brand: g.brand, model: g.model, year: g.year, condition: g.condition,
      seller_type: g.seller_type, quantity: g.quantity, accepts_offers: g.accepts_offers, min_offer_pence: g.min_offer_pence, shipping_pence: g.shipping_pence,
      collection: g.collection, location: g.location ?? geo?.place ?? null, postcode_area: g.postcode_area, lat: geo?.lat ?? null, lng: geo?.lng ?? null,
      returns_days: g.returns_days, includes: g.includes,
    })
    .select("id")
    .single();
  if (error || !row) {
    console.error("[gear POST]", error?.message);
    return NextResponse.json({ error: "Couldn't create the listing. Please try again." }, { status: 500 });
  }
  const { error: pErr } = await admin.from("marketplace_listing_photos").insert(g.photos.map((url, position) => ({ listing_id: row.id, url, position })));
  if (pErr) {
    await admin.from("marketplace_listings").delete().eq("id", row.id).eq("seller_id", user.id);
    return NextResponse.json({ error: "Couldn't save the photos. Please try again." }, { status: 500 });
  }
  // Tell people whose "Alert me" search matches (never blocks the listing).
  await alertSavedSearches({ id: row.id, seller_id: user.id, department: g.department, category: g.category, title: g.title, brand: g.brand, model: g.model, condition: g.condition, price_pence: g.price_pence, shipping_pence: g.shipping_pence, collection: g.collection, lat: geo?.lat ?? null, lng: geo?.lng ?? null, seller_type: g.seller_type, accepts_offers: g.accepts_offers }).catch((e) => console.error("[gear alerts]", e));
  return NextResponse.json({ ok: true, id: row.id });
}
