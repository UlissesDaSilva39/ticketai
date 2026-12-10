import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds, UUID } from "@/lib/privacy/blocks";
import { listingItem, serviceItem, type ShopItem } from "@/lib/posts/shop";
import { LISTING_COLS, SERVICE_COLS } from "@/lib/posts/shop-server";
import { sessionFormatLabel, sessionWhen } from "@/lib/live/sessions";
import { displayName } from "@/lib/display";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const quiet = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

/**
 * GET /api/network/extras?ids=<suggested people, comma separated>
 * What makes My Network useful beyond people: Sessions from your network, services to
 * hire, things for sale, and for each suggested person their latest track, their
 * cheapest service and whether their profile is boosted ("Featured").
 * Public fields only; blocked members never appear.
 */
export async function GET(req: Request) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const admin = createAdminClient();
  const hidden = new Set(await hiddenUserIds(user.id));
  const ids = [...new Set((new URL(req.url).searchParams.get("ids") ?? "").split(",").filter((x) => UUID.test(x)))].filter((x) => x !== user.id && !hidden.has(x)).slice(0, 40);

  const [follows, friends] = await Promise.all([
    quiet<Row>(admin.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "user").limit(2000)),
    quiet<Row>(admin.from("friendships").select("user_id, friend_id").eq("status", "accepted").or(`user_id.eq.${user.id},friend_id.eq.${user.id}`).limit(2000)),
  ]);
  const network = new Set<string>([
    ...follows.map((f) => f.target_id as string),
    ...friends.map((f) => (f.user_id === user.id ? f.friend_id : f.user_id) as string),
  ].filter((x) => x && x !== user.id && !hidden.has(x)));
  const near = [...new Set([...network, ...ids])];
  const ok = (id: unknown) => typeof id === "string" && id !== user.id && !hidden.has(id);

  // Sessions: live first, then soonest. From your network when there are any, otherwise across GRID.
  const sessionRows = await quiet<Row>(admin.from("live_streams").select("id, host_id, title, format, status, scheduled_for, ticket_pence, priority_pence").not("format", "is", null).in("status", ["live", "scheduled"]).order("status", { ascending: true }).order("scheduled_for", { ascending: true }).limit(40));
  const visibleSessions = sessionRows.filter((s) => ok(s.host_id));
  const fromNetwork = visibleSessions.filter((s) => network.has(s.host_id as string));
  const sessionsPick = (fromNetwork.length ? fromNetwork : visibleSessions).slice(0, 3);

  // Services and things for sale from your network (and the people suggested to you).
  const [serviceRows, shopRows] = await Promise.all([
    near.length ? quiet<Row>(admin.from("service_listings").select(SERVICE_COLS).eq("status", "active").in("seller_id", near).order("rating_count", { ascending: false }).limit(60)) : Promise.resolve([] as Row[]),
    network.size ? quiet<Row>(admin.from("marketplace_listings").select(LISTING_COLS).eq("status", "active").in("seller_id", [...network]).order("created_at", { ascending: false }).limit(12)) : Promise.resolve([] as Row[]),
  ]);
  let services: ShopItem[] = serviceRows.filter((r) => ok(r.seller_id)).map(serviceItem).filter((i) => i.available);
  let servicesScope: "network" | "popular" = "network";
  const serviceOfPerson = new Map<string, ShopItem>();
  for (const s of services) {
    const cur = serviceOfPerson.get(s.sellerId);
    if (ids.includes(s.sellerId) && (!cur || (s.pricePence ?? Infinity) < (cur.pricePence ?? Infinity))) serviceOfPerson.set(s.sellerId, s);
  }
  if (!services.length) {
    services = (await quiet<Row>(admin.from("service_listings").select(SERVICE_COLS).eq("status", "active").order("rating_count", { ascending: false }).limit(10))).filter((r) => ok(r.seller_id)).map(serviceItem).filter((i) => i.available);
    servicesScope = "popular";
  }
  const shopOk = shopRows.filter((r) => ok(r.seller_id));
  const shopRates = await sellerFeeRates(shopOk.map((r) => r.seller_id as string)); // prices include GRID's fee
  const shop = shopOk.map((r) => listingItem(r, shopRates.get(r.seller_id as string))).filter((i) => i.available).slice(0, 3);

  // Latest public track per suggested person, and which of them are boosted right now.
  const nowIso = new Date().toISOString();
  const [trackRows, boostRows] = await Promise.all([
    ids.length ? quiet<Row>(admin.from("posts").select("id, author_id, audio_url, audio_title, audience, publish_at, created_at").in("author_id", ids).not("audio_url", "is", null).order("created_at", { ascending: false }).limit(120)) : Promise.resolve([] as Row[]),
    ids.length ? quiet<Row>(admin.from("boosts").select("ref_id").eq("kind", "profile").eq("status", "active").gt("ends_at", nowIso).in("ref_id", ids)) : Promise.resolve([] as Row[]),
  ]);
  const trackOf = new Map<string, { id: string; title: string; audio: string }>();
  for (const t of trackRows) {
    const a = t.author_id as string;
    const pub = (t.audience ?? "everyone") === "everyone" && (!t.publish_at || String(t.publish_at) <= nowIso);
    const audio = String(t.audio_url ?? "");
    if (!pub || trackOf.has(a) || !(/^https:\/\//i.test(audio) || audio.startsWith("/"))) continue;
    trackOf.set(a, { id: t.id as string, title: String(t.audio_title ?? "").trim() || "Latest track", audio });
  }

  // Names for the sessions, services and items.
  const nameIds = [...new Set([...sessionsPick.map((s) => s.host_id as string), ...services.slice(0, 3).map((s) => s.sellerId), ...shop.map((s) => s.sellerId)])];
  const names = new Map<string, string>();
  if (nameIds.length) for (const p of await quiet<Row>(admin.from("profiles").select("id, full_name, username").in("id", nameIds))) names.set(p.id as string, displayName(p));

  const sids = sessionsPick.map((s) => s.id as string);
  const rsvps = sids.length ? await quiet<Row>(admin.from("live_rsvps").select("stream_id, user_id").in("stream_id", sids).limit(20000)) : [];
  const going = new Map<string, number>(); const mine = new Set<string>();
  for (const r of rsvps) { going.set(r.stream_id as string, (going.get(r.stream_id as string) ?? 0) + 1); if (r.user_id === user.id) mine.add(r.stream_id as string); }

  const people: Record<string, { featured: boolean; track: { id: string; title: string; audio: string } | null; service: { title: string; pricePence: number | null; priceFrom: boolean; href: string } | null }> = {};
  const featured = new Set(boostRows.map((b) => b.ref_id as string));
  for (const id of ids) {
    const s = serviceOfPerson.get(id);
    people[id] = { featured: featured.has(id), track: trackOf.get(id) ?? null, service: s ? { title: s.title, pricePence: s.pricePence, priceFrom: s.priceFrom || (s.pricePence !== null), href: s.action.href } : null };
  }

  return NextResponse.json({
    sessions: sessionsPick.map((s) => ({
      id: s.id, title: s.title, host: names.get(s.host_id as string) ?? "GRID artist", live: s.status === "live",
      label: s.status === "live" ? "Live now" : sessionWhen(s.scheduled_for as string | null) ?? "Coming up",
      format: sessionFormatLabel(s.format as string) ?? "Session",
      ticketPence: (s.ticket_pence as number | null) ?? null, priorityPence: (s.priority_pence as number | null) ?? null,
      going: going.get(s.id as string) ?? 0, mine: mine.has(s.id as string),
    })),
    sessionsScope: fromNetwork.length ? "network" : "grid",
    services: services.slice(0, 3).map((s) => ({ ...s, seller: names.get(s.sellerId) ?? "GRID member" })),
    servicesScope,
    shop: shop.map((s) => ({ ...s, seller: names.get(s.sellerId) ?? "GRID member" })),
    people,
  }, { headers: { "cache-control": "no-store" } });
}
