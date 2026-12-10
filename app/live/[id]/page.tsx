import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { liveCategoryLabel } from "@/lib/live/catalog";
import { displayName } from "@/lib/live/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serviceItem } from "@/lib/posts/shop";
import { accessFor, loadPaidSession, privateSource, stateOf } from "@/lib/live/session-pay";
import { replayOpen, ticketOnSale } from "@/lib/live/session-money";
import LiveRoom from "./LiveRoom";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";
import { SELLER_FEE_RATE, withSellerFee } from "@/lib/fees";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createServerSupabase();
  const COLS = "id, host_id, title, description, category, provider, provider_ref, status, scheduled_for, started_at, goal_coins, goal_label";
  // GRID Sessions columns arrive with the 20270102 migration; until then every room is a normal live.
  const withSession = await supabase.from("live_streams").select(`${COLS}, format, qa_enabled`).eq("id", id).maybeSingle();
  const s = (withSession.error ? (await supabase.from("live_streams").select(COLS).eq("id", id).maybeSingle()).data : withSession.data) as
    | (NonNullable<typeof withSession.data> & { format?: string | null; qa_enabled?: boolean | null })
    | null;
  return s ? { supabase, s } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load((await params).id);
  if (!r) return { title: "GRID LIVE" };
  const { data: host } = await r.supabase.from("profiles").select("full_name, username").eq("id", r.s.host_id).maybeSingle();
  const title = `${r.s.status === "live" ? "LIVE: " : ""}${r.s.title} · ${displayName(host)}`;
  return { title: `${title} | GRID LIVE`, description: r.s.description ?? `${liveCategoryLabel(r.s.category)} on GRID LIVE. Watch, chat and send gifts.`, openGraph: { title, type: "video.other" } };
}

export default async function LivePage({ params }: Props) {
  const { id } = await params;
  const r = await load(id);
  if (!r) notFound();
  const { supabase, s } = r;
  const [{ data: host }, { data: products }, { data: auth }] = await Promise.all([
    supabase.from("profiles").select("full_name, username, avatar_url, headline").eq("id", s.host_id).maybeSingle(),
    supabase.from("live_products").select("id, kind, ref_id, url, title, price_pence, image_url, pinned, position").eq("stream_id", s.id).order("position"),
    supabase.auth.getUser(),
  ]);
  const user = auth.user;
  // Products are shown with GRID's fee included: beats, packs, merch and licences (gear has no buyer fee).
  const marketIds = (products ?? []).filter((p) => p.kind === "marketplace" && p.ref_id).map((p) => p.ref_id as string);
  const [hostRates, { data: gearRows }] = await Promise.all([
    sellerFeeRates([s.host_id]),
    marketIds.length ? createAdminClient().from("marketplace_listings").select("id").in("id", marketIds).eq("kind", "gear") : Promise.resolve({ data: [] as { id: string }[] }),
  ]);
  const gearIds = new Set((gearRows ?? []).map((g) => g.id as string));
  const hostRate = hostRates.get(s.host_id) ?? SELLER_FEE_RATE;
  const shownPrice = (p: { kind: string; ref_id: string | null; price_pence: number | null }) =>
    p.price_pence === null || p.price_pence === undefined ? p.price_pence : (p.kind === "marketplace" && !gearIds.has(String(p.ref_id))) || p.kind === "licence" ? withSellerFee(p.price_pence, hostRate) : p.price_pence;

  // GRID Sessions: the host's best service (Hire button), follow state and reminders.
  let session = null;
  let providerRef: string = s.provider_ref;
  let paid = null;
  if (s.format) {
    const admin = createAdminClient();
    const [{ data: services }, { data: follow }, { count: going }, { data: rsvp }] = await Promise.all([
      admin.from("service_listings").select("id, seller_id, title, specialty, packages, mode, city, cover_url, status, rating_avg, rating_count, orders_completed").eq("seller_id", s.host_id).eq("status", "active").limit(20),
      user ? admin.from("follows").select("id").eq("follower_id", user.id).eq("target_type", "user").eq("target_id", s.host_id).maybeSingle() : Promise.resolve({ data: null }),
      admin.from("live_rsvps").select("user_id", { count: "exact", head: true }).eq("stream_id", s.id),
      user ? admin.from("live_rsvps").select("user_id").eq("stream_id", s.id).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const best = (services ?? []).map((r) => serviceItem(r as Record<string, unknown>)).filter((x) => x.available).sort((a, b) => (Number(b.proof !== null) - Number(a.proof !== null)) || (a.pricePence ?? 1e9) - (b.pricePence ?? 1e9))[0];
    const rating = (services ?? []).reduce<{ avg: number; count: number }>((acc, r) => ((r.rating_count ?? 0) > acc.count ? { avg: Number(r.rating_avg ?? 0), count: r.rating_count ?? 0 } : acc), { avg: 0, count: 0 });
    session = {
      format: s.format,
      qaEnabled: s.qa_enabled !== false,
      hostId: s.host_id,
      following: !!follow,
      going: going ?? 0,
      remind: !!rsvp,
      hire: best ? { href: `/services/${best.id}`, fromPence: best.pricePence } : null,
      rating: rating.count ? rating : null,
    };

    // Part 2: paid extras. The real stream/replay link is only given to people with access.
    const ps = await loadPaidSession(s.id);
    if (ps) {
      const access = await accessFor(ps, user?.id ?? null);
      const priv = ps.ticket_pence || ps.status === "ended" ? await privateSource(s.id) : null;
      if (access.allowed && priv && ps.ticket_pence) providerRef = priv.provider_ref;
      // Free sessions keep their replay up; paid ones for the days the host chose.
      const replayUp = !!priv?.replay_url && (ps.ticket_pence ? replayOpen(stateOf(ps)) : true);
      const { count: holders } = ps.ticket_pence ? await admin.from("session_purchases").select("id", { count: "exact", head: true }).eq("stream_id", s.id).eq("kind", "ticket").in("status", ["paid", "earned"]) : { count: 0 };
      paid = {
        ticketPence: ps.ticket_pence,
        backstageFree: ps.backstage_free,
        priorityPence: ps.priority_pence,
        slotPence: ps.slot_pence,
        slotCount: ps.slot_count,
        replayDays: ps.replay_days,
        access: access.allowed,
        via: access.via,
        holders: holders ?? 0,
        onSale: !!ps.ticket_pence && ticketOnSale(stateOf(ps), !!priv?.replay_url),
        replay: replayUp ? { url: access.allowed ? priv!.replay_url : null, until: ps.ended_at && ps.replay_days ? new Date(Date.parse(ps.ended_at) + ps.replay_days * 86400000).toISOString() : null } : null,
        replayUrlForHost: user?.id === s.host_id ? priv?.replay_url ?? null : null,
      };
    }
  }

  return (
    <LiveRoom
      stream={{
        id: s.id,
        title: s.title,
        description: s.description,
        category: s.category,
        provider: s.provider as "youtube" | "twitch",
        providerRef,
        status: s.status as "scheduled" | "live" | "ended",
        scheduledFor: s.scheduled_for,
        goalCoins: s.goal_coins,
        goalLabel: s.goal_label,
      }}
      host={{ name: displayName(host), username: host?.username ?? null, avatarUrl: host?.avatar_url ?? null, headline: host?.headline ?? null }}
      products={(products ?? []).map((p) => ({ id: p.id, kind: p.kind, refId: p.ref_id, url: p.url, title: p.title, pricePence: shownPrice(p), imageUrl: p.image_url, pinned: p.pinned }))}
      viewer={{ signedIn: !!user, isHost: user?.id === s.host_id }}
      gridSession={session}
      paid={paid}
    />
  );
}
