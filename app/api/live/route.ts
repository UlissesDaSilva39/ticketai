import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { isLiveCategory, parseStreamLink } from "@/lib/live/catalog";
import { UUID, currentUser, displayName } from "@/lib/live/server";
import { notifyServer } from "@/lib/notify-server";
import { SESSION_FORMATS, defaultSessionPost, isSessionFormat, sessionWhen } from "@/lib/live/sessions";
import { DEFAULT_REPLAY_DAYS, PRIVATE_REF, checkPaidExtras } from "@/lib/live/session-money";
import { canSellTickets } from "@/lib/live/session-pay";

export const dynamic = "force-dynamic";

type ProductIn = { kind?: string; refId?: string; url?: string; title?: string; pricePence?: number };

// POST /api/live: set up a live room (go live now or schedule it).
export async function POST(req: NextRequest) {
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in to go live." }, { status: 401 });
  if (!rateLimit(`live-new:${user.id}`, 10, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "You've set up a lot of lives. Try again later." }, { status: 429 });
  }

  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? "").trim().slice(0, 120);
  const description = String(b.description ?? "").trim().slice(0, 1000) || null;
  const source = parseStreamLink(String(b.link ?? ""));
  if (title.length < 3) return NextResponse.json({ error: "Give your live a title." }, { status: 400 });
  // GRID Sessions: a professional format picks the room's category for it.
  const format = isSessionFormat(b.format) ? b.format : null;
  if (format) b.category = SESSION_FORMATS.find((f) => f.id === format)!.category;
  if (!isLiveCategory(b.category)) return NextResponse.json({ error: "Choose what kind of live it is." }, { status: 400 });
  if (!source) return NextResponse.json({ error: "Paste your YouTube Live or Twitch channel link." }, { status: 400 });

  // GRID Sessions part 2: paid extras (all optional, off by default).
  const paid = format ? checkPaidExtras(b) : null;
  if (paid && "error" in paid) return NextResponse.json({ error: paid.error }, { status: 400 });
  const extras = paid && "cols" in paid ? paid.cols : null;
  const hasExtras = !!extras && (extras.ticket_pence !== null || extras.priority_pence !== null || extras.slot_pence !== null);
  if (extras?.ticket_pence) {
    if (!(await canSellTickets(user.id))) return NextResponse.json({ error: "Paid tickets are for GRID Pro and Premium members. Priority questions and feedback slots are open to everyone.", upgrade: "/pro" }, { status: 403 });
    if (source.provider !== "youtube") return NextResponse.json({ error: "For a paid session, stream on YouTube as Unlisted and paste that link. Twitch channels are public, so they can't be kept for ticket holders." }, { status: 400 });
    if (extras.replay_days === null && b.replay !== false) extras.replay_days = DEFAULT_REPLAY_DAYS;
  }

  const goLiveNow = b.goLiveNow === true;
  let scheduledFor: string | null = null;
  if (!goLiveNow) {
    const t = Date.parse(String(b.scheduledFor ?? ""));
    if (!Number.isFinite(t) || t < Date.now() - 5 * 60_000) return NextResponse.json({ error: "Pick a start time in the future, or go live now." }, { status: 400 });
    scheduledFor = new Date(t).toISOString();
  }
  const goalCoins = b.goalCoins ? Math.round(Number(b.goalCoins)) : null;
  if (goalCoins !== null && !(goalCoins >= 100 && goalCoins <= 10_000_000)) return NextResponse.json({ error: "Goals start at 100 coins." }, { status: 400 });
  const goalLabel = goalCoins ? String(b.goalLabel ?? "").trim().slice(0, 80) || null : null;

  const admin = createAdminClient();

  // Products: only the host's own active listings, or https links (tickets, merch store, pre-save…).
  const rawProducts: ProductIn[] = Array.isArray(b.products) ? b.products.slice(0, 12) : [];
  const products: Record<string, unknown>[] = [];
  for (const [i, p] of rawProducts.entries()) {
    if (p.kind === "marketplace" && typeof p.refId === "string" && UUID.test(p.refId)) {
      const { data: l } = await admin.from("marketplace_listings").select("id, seller_id, title, price_pence, cover_url, status").eq("id", p.refId).maybeSingle();
      if (l && l.seller_id === user.id && l.status === "active") products.push({ kind: "marketplace", ref_id: l.id, title: l.title, price_pence: l.price_pence, image_url: l.cover_url, position: i });
    } else if (p.kind === "licence" && typeof p.refId === "string" && UUID.test(p.refId)) {
      const { data: l } = await admin.from("licence_listings").select("id, owner_id, track_title, price_creator, price_commercial, price_sync, cover_url, status").eq("id", p.refId).maybeSingle();
      if (l && l.owner_id === user.id && l.status === "active") {
        const from = Math.min(...[l.price_creator, l.price_commercial, l.price_sync].filter((x): x is number => x != null));
        products.push({ kind: "licence", ref_id: l.id, title: `Licence "${l.track_title}"`.slice(0, 120), price_pence: Number.isFinite(from) ? from : null, image_url: l.cover_url, position: i });
      }
    } else if (p.kind === "link" && typeof p.url === "string" && /^https:\/\/\S+$/.test(p.url.trim())) {
      const t = String(p.title ?? "").trim().slice(0, 120);
      if (t) {
        const price = p.pricePence == null || p.pricePence === ("" as unknown) ? null : Math.round(Number(p.pricePence));
        products.push({ kind: "link", url: p.url.trim().slice(0, 500), title: t, price_pence: price != null && price >= 0 && price <= 1_000_000 ? price : null, position: i });
      }
    }
  }

  const { data, error } = await admin
    .from("live_streams")
    .insert({
      host_id: user.id,
      title,
      description,
      category: b.category,
      provider: source.provider,
      // Paid sessions: the real link is kept in a private table, shown to ticket holders only.
      provider_ref: extras?.ticket_pence ? PRIVATE_REF : source.ref,
      status: goLiveNow ? "live" : "scheduled",
      scheduled_for: scheduledFor,
      started_at: goLiveNow ? new Date().toISOString() : null,
      goal_coins: goalCoins,
      goal_label: goalLabel,
      ...(format ? { format, qa_enabled: b.qaEnabled !== false } : {}),
      ...(hasExtras ? extras : {}),
    })
    .select("id")
    .single();
  if (format && error && /format|qa_enabled|ticket_pence|priority_pence|slot_|replay_days|backstage_free|schema cache/i.test(error.message)) {
    return NextResponse.json({ error: hasExtras ? "Paid sessions are being switched on. Please try again soon, or leave the paid extras off." : "GRID Sessions are being switched on. Please try again soon." }, { status: 503 });
  }
  if (error || !data) {
    console.error("[live POST]", error?.message);
    return NextResponse.json({ error: "GRID LIVE is being set up. Please try again soon." }, { status: 500 });
  }
  if (extras?.ticket_pence) {
    const { error: privErr } = await admin.from("live_stream_private").insert({ stream_id: data.id, provider: source.provider, provider_ref: source.ref });
    if (privErr) {
      await admin.from("live_streams").delete().eq("id", data.id); // just created, nothing attached yet
      return NextResponse.json({ error: "Paid sessions are being switched on. Please try again soon." }, { status: 503 });
    }
  }
  if (products.length) {
    products[0].pinned = true;
    await admin.from("live_products").insert(products.map((p) => ({ ...p, stream_id: data.id })));
  }
  await admin.from("live_messages").insert({ stream_id: data.id, kind: "system", body: goLiveNow ? "The live has started. Say hi!" : "Live scheduled. Chat opens now." });
  // Sessions are announced in the feed with a session card (Remind me / Join).
  if (format && b.postToFeed !== false) {
    const text = String(b.postText ?? "").trim().slice(0, 2000) || defaultSessionPost(format, title, goLiveNow ? null : sessionWhen(scheduledFor));
    const { supabase } = await currentUser();
    const { error: postErr } = await supabase.from("posts").insert({ author_id: user.id, author_type: "user", body: text, live_id: data.id });
    if (postErr) console.error("[sessions] feed post failed:", postErr.message);
  }
  if (goLiveNow) {
    const { data: me } = await admin.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle();
    const { data: followers } = await admin.from("follows").select("follower_id").eq("target_type", "user").eq("target_id", user.id).limit(1000);
    for (const f of followers ?? []) {
      await notifyServer({ userId: f.follower_id, type: "live", title: `${displayName(me)} is live: ${title}`, body: "Join now and send a gift.", href: `/live/${data.id}` }).catch(() => undefined);
    }
  }
  return NextResponse.json({ id: data.id });
}
