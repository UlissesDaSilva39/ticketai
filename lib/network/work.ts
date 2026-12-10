// Server-only: "Work with people in your network". For people you follow or are connected to
// (topped up with popular bookable members), what you can pay them for on GRID:
// book their service, send a paid demo / priority message, or see the gigs they're hiring for.
import { createAdminClient } from "@/lib/supabase/admin";
import { displayName, roleLabel } from "@/lib/display";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { SUBMISSION_PRICE } from "@/lib/submissions/catalog";
import { sellerBalance } from "@/lib/marketplace-seller";
import { withBuyerFee } from "@/lib/services/catalog";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
// Cheapest package as the buyer pays it (GRID's service fee included).
const pkgMin = (pkgs: unknown) => { const p = (Array.isArray(pkgs) ? pkgs : []).map((x: Row) => Number(x.price_pence)).filter((n) => n > 0).map(withBuyerFee); return p.length ? Math.min(...p) : null; };

export type WorkCard = {
  id: string; name: string; username: string | null; avatar: string | null; role: string; city: string | null; inNetwork: boolean; nearMe: boolean;
  book: { href: string; title: string; fromPence: number | null } | null;
  demo: { href: string; pence: number } | null;
  message: { href: string; pence: number } | null;
  hiring: { count: number; href: string } | null;
  rating: number | null; reviews: number; booked: number; verified: boolean;
};

export async function workWithNetwork(viewerId: string): Promise<WorkCard[]> {
  const admin = createAdminClient();
  const hidden = new Set(await hiddenUserIds(viewerId));
  const [follows, friends, me] = await Promise.all([
    quiet(admin.from("follows").select("target_id").eq("follower_id", viewerId).eq("target_type", "user").limit(500)),
    quiet(admin.from("friendships").select("user_id, friend_id").eq("status", "accepted").or(`user_id.eq.${viewerId},friend_id.eq.${viewerId}`).limit(500)),
    admin.from("profiles").select("city").eq("id", viewerId).maybeSingle(),
  ]);
  const network = new Set([...follows.map((f) => f.target_id as string), ...friends.map((f) => (f.user_id === viewerId ? f.friend_id : f.user_id) as string)].filter((id) => id && id !== viewerId && !hidden.has(id)));
  const ids = [...network].slice(0, 200);
  const today = new Date().toISOString().slice(0, 10);

  // What people in your network offer; if that's thin, add popular bookable members across GRID.
  const [svc, rev, opps] = await Promise.all([
    ids.length ? quiet(admin.from("service_listings").select("id, seller_id, title, packages, rating_avg, rating_count, orders_completed").eq("status", "active").in("seller_id", ids).limit(200)) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("reviewers").select("user_id, price_pence, verified, accepts_demos, active").eq("active", true).eq("accepts_demos", true).in("user_id", ids)) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("opportunities").select("id, created_by, deadline").in("created_by", ids).limit(200)) : Promise.resolve([] as Row[]),
  ]);
  let extraSvc: Row[] = [];
  const offering = new Set([...svc.map((s) => s.seller_id as string), ...rev.map((r) => r.user_id as string), ...opps.map((o) => o.created_by as string)]);
  if (offering.size < 6) {
    extraSvc = (await quiet(admin.from("service_listings").select("id, seller_id, title, packages, rating_avg, rating_count, orders_completed").eq("status", "active").order("rating_count", { ascending: false }).limit(30)))
      .filter((s) => s.seller_id !== viewerId && !hidden.has(s.seller_id as string) && !network.has(s.seller_id as string));
  }
  const allSvc = [...svc, ...extraSvc];
  const people = [...new Set([...offering, ...extraSvc.map((s) => s.seller_id as string)])].slice(0, 24);
  if (!people.length) return [];
  const profiles = await quiet(admin.from("profiles").select("id, full_name, username, avatar_url, role, genre, city, is_public").in("id", people));
  const myCity = String((me.data as Row | null)?.city ?? "").trim().toLowerCase();

  const cards: WorkCard[] = [];
  for (const p of profiles) {
    const id = p.id as string;
    if (p.is_public === false) continue;
    const mine = allSvc.filter((s) => s.seller_id === id);
    const cheapest = mine.map((s) => ({ s, from: pkgMin(s.packages) })).sort((a, b) => (a.from ?? Infinity) - (b.from ?? Infinity))[0];
    const reviews = mine.reduce((t, s) => t + (Number(s.rating_count) || 0), 0);
    const rating = reviews ? mine.reduce((t, s) => t + Number(s.rating_avg) * (Number(s.rating_count) || 0), 0) / reviews : null;
    const r = rev.find((x) => x.user_id === id);
    const open = opps.filter((o) => o.created_by === id && (!o.deadline || String(o.deadline) >= today)).length;
    const city = (p.city as string) || null;
    cards.push({
      id, name: displayName(p), username: (p.username as string) ?? null, avatar: (p.avatar_url as string) ?? null,
      role: roleLabel(p.role as string, null), city, inNetwork: network.has(id), nearMe: !!myCity && !!city && city.trim().toLowerCase() === myCity,
      book: cheapest ? { href: `/services/${cheapest.s.id}`, title: cheapest.s.title as string, fromPence: cheapest.from } : null,
      demo: r ? { href: `/submit?to=${id}&kind=demo`, pence: SUBMISSION_PRICE.demo } : null,
      message: r ? { href: `/submit?to=${id}&kind=message`, pence: SUBMISSION_PRICE.message } : null,
      hiring: open ? { count: open, href: `/jobs?by=${id}` } : null,
      rating, reviews, booked: mine.reduce((t, s) => t + (Number(s.orders_completed) || 0), 0), verified: !!r?.verified,
    });
  }
  // In your network first, then most useful (more ways to work together), then best rated.
  const ways = (c: WorkCard) => (c.book ? 1 : 0) + (c.demo ? 1 : 0) + (c.hiring ? 1 : 0);
  return cards.sort((a, b) => Number(b.inNetwork) - Number(a.inNetwork) || ways(b) - ways(a) || (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 12);
}

/** The hero numbers: what this member has earned on GRID, booking requests this month, profile views (30 days). */
export async function networkStats(viewerId: string) {
  const admin = createAdminClient();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const [bal, quotes, views] = await Promise.all([
    sellerBalance(admin, viewerId).catch(() => null),
    admin.from("service_quotes").select("id", { count: "exact", head: true }).eq("seller_id", viewerId).gte("created_at", monthStart),
    admin.from("profile_views").select("viewer_id", { count: "exact", head: true }).eq("viewed_id", viewerId).gte("viewed_at", since30),
  ]);
  return { earnedPence: bal?.totalPence ?? 0, requests: quotes.error ? 0 : quotes.count ?? 0, views: views.error ? 0 : views.count ?? 0 };
}
