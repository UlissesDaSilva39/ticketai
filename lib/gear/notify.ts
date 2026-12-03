// Server-only: alerts for gear (saved searches, price drops, offers).
// In-app notifications always; email when RESEND_API_KEY is set.
import { createHmac } from "crypto";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { matchesSearch, type ListingForMatch, type SearchQuery } from "./offers";

const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://ticketai-grid-8779.vercel.app").replace(/\/$/, "");
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Signed one-click unsubscribe link for a saved search. */
export const unsubToken = (id: string) => createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "grid").update(`alert:${id}`).digest("hex").slice(0, 32);

async function emailOf(userId: string) {
  try {
    const { data } = await createAdminClient().auth.admin.getUserById(userId);
    return data.user?.email ?? null;
  } catch {
    return null;
  }
}

async function sendEmail(to: string | null, subject: string, text: string) {
  if (!to || !process.env.RESEND_API_KEY) return;
  await new Resend(process.env.RESEND_API_KEY).emails
    .send({ from: process.env.RESEND_FROM || "GRID Marketplace <onboarding@resend.dev>", to, subject: subject.slice(0, 150), text })
    .catch((e: unknown) => console.error("[gear email]", e instanceof Error ? e.message : e));
}

/** A new listing went live: tell everyone whose "Alert me" search it matches (not the seller). */
export async function alertSavedSearches(listing: ListingForMatch & { id: string; seller_id: string }) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("marketplace_saved_searches").select("id, user_id, query, label, email").eq("active", true).limit(5000);
  if (error) return 0;
  const hits = (data ?? []).filter((s) => s.user_id !== listing.seller_id && matchesSearch(listing, s.query as SearchQuery));
  const url = `${siteUrl()}/marketplace/gear/${listing.id}`;
  for (const s of hits.slice(0, 500)) {
    await notifyServer({ userId: s.user_id, type: "marketplace_sale", title: `New gear for “${s.label}”`, body: `${listing.title}: ${gbp(listing.price_pence)}`, href: `/marketplace/gear/${listing.id}` }).catch(() => undefined);
    if (s.email) await sendEmail(await emailOf(s.user_id), `New on GRID: ${listing.title} (${gbp(listing.price_pence)})`, `Something new matches your GRID alert “${s.label}”:\n\n${listing.title}\n${gbp(listing.price_pence)}\n${url}\n\nGood gear goes quickly.\n\nStop these alerts: ${siteUrl()}/api/marketplace/alerts/unsubscribe?id=${s.id}&t=${unsubToken(s.id)}`);
    await admin.from("marketplace_saved_searches").update({ last_alert_at: new Date().toISOString() }).eq("id", s.id);
  }
  return hits.length;
}

/** The seller lowered the price: tell people who saved it. */
export async function alertPriceDrop(listing: { id: string; title: string; seller_id: string }, from: number, to: number) {
  const admin = createAdminClient();
  const { data } = await admin.from("marketplace_saves").select("user_id").eq("listing_id", listing.id).limit(2000);
  for (const s of data ?? []) {
    if (s.user_id === listing.seller_id) continue;
    await notifyServer({ userId: s.user_id, type: "marketplace_sale", title: `Price drop: ${listing.title}`, body: `Now ${gbp(to)} (was ${gbp(from)}).`, href: `/marketplace/gear/${listing.id}` }).catch(() => undefined);
    await sendEmail(await emailOf(s.user_id), `Price drop: ${listing.title} now ${gbp(to)}`, `Gear you saved on GRID is cheaper:\n\n${listing.title}\nNow ${gbp(to)} (was ${gbp(from)})\n${siteUrl()}/marketplace/gear/${listing.id}\n\nYou get this because you saved it. Unsave it on the page to stop.`);
  }
}

/** Offer updates go to the other side, in-app and by email. */
export async function tellOffer(userId: string, title: string, body: string) {
  await notifyServer({ userId, type: "marketplace_sale", title, body, href: "/marketplace/orders?tab=offers" }).catch(() => undefined);
  await sendEmail(await emailOf(userId), title, `${body}\n\nSee your offers: ${siteUrl()}/marketplace/orders?tab=offers`);
}
