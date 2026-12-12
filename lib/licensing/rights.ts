// Server-only: what GRID does when a licensed track has a rights problem (agreement clause 7.4).
// Pause it while checking, restore it, or remove it and refund every buyer in full (GRID fee included).
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { notifyServer } from "@/lib/notify-server";
import { formatGbp } from "./agreement";

type Deal = { id: string; buyer_id: string; amount_pence: number; fee_pence: number; stripe_payment_intent: string | null };

/** The track and its live licences (for the admin queue). */
export async function rightsSummary(listingId: string) {
  const admin = createAdminClient();
  const [{ data: l }, { data: deals }] = await Promise.all([
    admin.from("licence_listings").select("id, owner_id, track_title, artist_name, status").eq("id", listingId).maybeSingle(),
    admin.from("licence_deals").select("id, buyer_id, amount_pence, fee_pence, stripe_payment_intent").eq("listing_id", listingId).eq("status", "active").limit(1000),
  ]);
  if (!l) return null;
  const live = (deals ?? []) as Deal[];
  return {
    id: l.id as string, ownerId: l.owner_id as string, title: l.track_title as string, artist: l.artist_name as string, status: l.status as string,
    activeDeals: live.length, paidPence: live.reduce((t, d) => t + d.amount_pence + d.fee_pence, 0),
  };
}

/** Pause (no new sales while GRID checks) or restore a track. Tells the artist. */
export async function setTrackStatus(listingId: string, status: "paused" | "active") {
  const s = await rightsSummary(listingId);
  if (!s) return { error: "Track not found." } as const;
  const { error } = await createAdminClient().from("licence_listings").update({ status }).eq("id", listingId);
  if (error) return { error: "Couldn't update the track." } as const;
  await notifyServer({
    userId: s.ownerId, type: "problem",
    title: status === "paused" ? `“${s.title}” is paused while GRID checks a rights report` : `“${s.title}” is back on sale`,
    body: status === "paused" ? "No new licences can be bought for now. Existing licences carry on. Reply to our email or contact licensing@grid.app with proof you own the rights." : "We've finished checking. Your track can be licensed again.",
    href: `/licensing/deal/${listingId}`,
  }).catch(() => undefined);
  return { ok: true, summary: { ...s, status } } as const;
}

/** Remove the track and refund every active licence in full through Stripe (GRID fee included). */
export async function removeAndRefund(listingId: string) {
  const s = await rightsSummary(listingId);
  if (!s) return { error: "Track not found." } as const;
  const admin = createAdminClient();
  await admin.from("licence_listings").update({ status: "deleted" }).eq("id", listingId);
  const { data } = await admin.from("licence_deals").select("id, buyer_id, amount_pence, fee_pence, stripe_payment_intent").eq("listing_id", listingId).eq("status", "active").limit(1000);
  let refunded = 0, refundedPence = 0;
  const failed: string[] = [];
  for (const d of (data ?? []) as Deal[]) {
    try {
      if (d.stripe_payment_intent) {
        // Same key every time: pressing the button twice can never refund twice.
        await stripe.refunds.create({ payment_intent: d.stripe_payment_intent, reason: "requested_by_customer", metadata: { type: "licence_rights", deal_id: d.id } }, { idempotencyKey: `licence-rights-refund-${d.id}` });
      }
      // The Stripe webhook also marks it refunded; doing it here shows the result straight away.
      await admin.from("licence_deals").update({ status: "refunded" }).eq("id", d.id).eq("status", "active");
      refunded++;
      refundedPence += d.amount_pence + d.fee_pence;
      await notifyServer({
        userId: d.buyer_id, type: "problem",
        title: `Refund: “${s.title}” was removed after a rights report`,
        body: `You'll get ${formatGbp(d.amount_pence + d.fee_pence)} back, GRID fee included (usually 5–10 days). Please don't use the track in new projects.`,
        href: "/licensing?tab=mine",
      }).catch(() => undefined);
    } catch (e) {
      console.error("[licence rights refund]", d.id, e instanceof Error ? e.message : e);
      failed.push(d.id);
    }
  }
  await notifyServer({
    userId: s.ownerId, type: "problem",
    title: `“${s.title}” was removed after a rights report`,
    body: refunded ? `${refunded} buyer${refunded === 1 ? " was" : "s were"} refunded (${formatGbp(refundedPence)}). Under the licence terms, the licence fees you earned are repaid to GRID.` : "It can no longer be licensed.",
    href: "/licensing?tab=sell",
  }).catch(() => undefined);
  return { ok: true, refunded, refundedPence, failed } as const;
}
