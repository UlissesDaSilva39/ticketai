// Server-only: GRID Remix data access. All reads go through the service key, and
// every route checks who the member is (owner, buyer or anyone signed in).
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { people, type Person } from "@/lib/writers/server";
import { REMIX_BUCKET, gbpWhole } from "./terms";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";
import { SELLER_FEE_RATE, withSellerFee } from "@/lib/fees";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

export const TRACK_COLS = "id, owner_id, title, artist_name, genre, bpm, song_key, description, cover_url, preview_path, stems_price_pence, artist_pct, status, created_at";

export type RemixCard = {
  id: string; title: string; artistName: string; owner: Person | null; genre: string | null; bpm: number | null; songKey: string | null;
  description: string | null; coverUrl: string | null; stemsPricePence: number; artistPct: number; status: string;
  /** What a buyer pays for the stems: price + the artist's GRID fee (shown everywhere buyers see a price). */
  stemsBuyerPence: number;
  stems: number; remixes: number; sales: number; hasPreview: boolean; createdAt: string;
};

/** Counts for a set of tracks: stems, official remixes and stem purchases. */
export async function trackCounts(ids: string[]) {
  const admin = createAdminClient();
  const empty = { stems: new Map<string, number>(), remixes: new Map<string, number>(), sales: new Map<string, number>(), earned: new Map<string, number>(), pending: new Map<string, number>() };
  if (!ids.length) return empty;
  const [stems, subs, buys] = await Promise.all([
    quiet(admin.from("remix_stems").select("track_id").in("track_id", ids)),
    quiet(admin.from("remix_submissions").select("track_id, status").in("track_id", ids)),
    quiet(admin.from("remix_purchases").select("track_id, amount_pence").in("track_id", ids).eq("status", "paid")),
  ]);
  const inc = (m: Map<string, number>, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);
  for (const s of stems) inc(empty.stems, s.track_id as string);
  for (const s of subs) { if (s.status === "approved") inc(empty.remixes, s.track_id as string); if (s.status === "pending") inc(empty.pending, s.track_id as string); }
  for (const b of buys) { inc(empty.sales, b.track_id as string); inc(empty.earned, b.track_id as string, Number(b.amount_pence) || 0); }
  return empty;
}

export async function toCards(rows: Row[]): Promise<RemixCard[]> {
  const [ppl, c, rates] = await Promise.all([people(rows.map((r) => r.owner_id as string)), trackCounts(rows.map((r) => r.id as string)), sellerFeeRates(rows.map((r) => r.owner_id as string))]);
  return rows.map((r) => {
    const id = r.id as string;
    return {
      id, title: r.title as string, artistName: r.artist_name as string, owner: ppl.get(r.owner_id as string) ?? null,
      genre: (r.genre as string) ?? null, bpm: (r.bpm as number) ?? null, songKey: (r.song_key as string) ?? null,
      description: (r.description as string) ?? null, coverUrl: (r.cover_url as string) ?? null,
      stemsPricePence: Number(r.stems_price_pence) || 0,
      stemsBuyerPence: withSellerFee(Number(r.stems_price_pence) || 0, rates.get(r.owner_id as string) ?? SELLER_FEE_RATE),
      artistPct: Number(r.artist_pct) || 50, status: r.status as string,
      stems: c.stems.get(id) ?? 0, remixes: c.remixes.get(id) ?? 0, sales: c.sales.get(id) ?? 0, hasPreview: !!r.preview_path,
      createdAt: r.created_at as string,
    };
  });
}

export async function loadTrack(id: string): Promise<Row | null> {
  const { data, error } = await createAdminClient().from("remix_tracks").select(TRACK_COLS).eq("id", id).maybeSingle();
  return error ? null : (data as Row | null);
}

/** Has this member paid for (or claimed free) stems of this track? */
export async function hasStems(trackId: string, userId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("remix_purchases").select("id").eq("track_id", trackId).eq("buyer_id", userId).eq("status", "paid").limit(1);
  return !!data?.length;
}

export async function signed(path: string | null | undefined, seconds = 3600, download?: string): Promise<string | null> {
  if (!path) return null;
  const { data } = await createAdminClient().storage.from(REMIX_BUCKET).createSignedUrl(path, seconds, download ? { download } : undefined);
  return data?.signedUrl ?? null;
}

/** Marks a stems purchase paid once Stripe confirms it. Safe to call more than once. */
export async function fulfilRemixSession(session: Stripe.Checkout.Session): Promise<{ purchaseId: string | null; trackId: string | null; paid: boolean }> {
  const purchaseId = session.metadata?.purchase_id ?? null;
  const trackId = session.metadata?.track_id ?? null;
  if (session.metadata?.type !== "remix_stems" || !purchaseId) return { purchaseId: null, trackId: null, paid: false };
  if (session.payment_status !== "paid") return { purchaseId, trackId, paid: false };
  const admin = createAdminClient();
  const { data: updated } = await admin.from("remix_purchases")
    .update({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null })
    .eq("id", purchaseId).eq("stripe_session_id", session.id).eq("status", "pending")
    .select("id, track_id, seller_id, buyer_id, amount_pence").maybeSingle();
  if (updated) {
    await notifyStemsSold(updated as Row);
    return { purchaseId, trackId: updated.track_id as string, paid: true };
  }
  const { data: existing } = await admin.from("remix_purchases").select("status, track_id").eq("id", purchaseId).maybeSingle();
  return { purchaseId, trackId: (existing?.track_id as string) ?? trackId, paid: existing?.status === "paid" };
}

export async function notifyStemsSold(p: Row) {
  const t = await loadTrack(p.track_id as string);
  const ppl = await people([p.buyer_id as string]);
  const who = ppl.get(p.buyer_id as string)?.name ?? "A producer";
  const amount = Number(p.amount_pence) || 0;
  await notifyServer({
    userId: p.seller_id as string, type: "remix",
    title: amount > 0 ? `${who} bought the stems for ${t?.title ?? "your track"}` : `${who} got the free stems for ${t?.title ?? "your track"}`,
    body: amount > 0 ? `You earned ${gbpWhole(amount)}. You'll be asked to approve their remix.` : "You'll be asked to approve their remix.",
    href: `/remix/track/${p.track_id}`,
  }).catch(() => undefined);
}

export async function handleRemixEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.type !== "remix_stems") return false;
    await fulfilRemixSession(session);
    return true;
  }
  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.type !== "remix_stems") return false;
    if (session.metadata.purchase_id) await createAdminClient().from("remix_purchases").update({ status: "cancelled" }).eq("id", session.metadata.purchase_id).eq("status", "pending");
    return true;
  }
  return false;
}
