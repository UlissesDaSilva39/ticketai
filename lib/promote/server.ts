// Server-only: paid promotions ("Boost anything"). Payment by Stripe Checkout;
// the return page and the webhook both activate it, exactly once.
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPromoKind, type PromoKind } from "./catalog";
import { isPublicNow } from "@/lib/posts/kinds";

/** What is being promoted, if the member owns it and it can still be promoted. */
export async function promotableTitle(kind: PromoKind, refId: string, userId: string): Promise<string | null> {
  const admin = createAdminClient();
  if (kind === "profile") return refId === userId ? "Your profile" : null;
  if (kind === "post") {
    const { data } = await admin.from("posts").select("*").eq("id", refId).maybeSingle();
    // Ads are shown to everyone, so only public posts that are already live can be promoted.
    return data && data.author_id === userId && isPublicNow(data) ? `Post: ${String(data.body ?? "").slice(0, 60) || "your post"}` : null;
  }
  if (kind === "service") {
    const { data } = await admin.from("service_listings").select("seller_id, title, status").eq("id", refId).maybeSingle();
    return data && data.seller_id === userId && data.status === "active" ? `Service: ${data.title}` : null;
  }
  if (kind === "group") {
    const { data } = await admin.from("grid_groups").select("owner_id, name").eq("id", refId).maybeSingle();
    return data && data.owner_id === userId ? `Group: ${data.name}` : null;
  }
  if (kind === "listing") {
    const { data } = await admin.from("marketplace_listings").select("seller_id, title, status").eq("id", refId).maybeSingle();
    return data && data.seller_id === userId && data.status === "active" ? `Listing: ${data.title}` : null;
  }
  const { data } = await admin.from("live_streams").select("host_id, title, status").eq("id", refId).maybeSingle();
  return data && data.host_id === userId && data.status !== "ended" ? `Live: ${data.title}` : null;
}

/** Turns a paid promotion on (idempotent). Returns the promotion row when active. */
export async function activatePromotion(session: Stripe.Checkout.Session) {
  const id = session.metadata?.promotion_id;
  if (session.metadata?.type !== "promotion" || !id || session.payment_status !== "paid") return null;
  const admin = createAdminClient();
  const { data: row } = await admin.from("boosts").select("*").eq("id", id).maybeSingle();
  if (!row) return null;
  if (row.status === "active") return row;
  if (row.stripe_session_id && row.stripe_session_id !== session.id) return null;

  const days = row.plan === "7d" ? 7 : row.plan === "3d" ? 3 : 1;
  const now = new Date();
  const ends = new Date(now.getTime() + days * 86400000).toISOString();
  // Only the first caller flips pending -> active.
  const { data: updated } = await admin
    .from("boosts")
    .update({ status: "active", starts_at: now.toISOString(), ends_at: ends, stripe_session_id: session.id })
    .eq("id", id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (!updated) return (await admin.from("boosts").select("*").eq("id", id).maybeSingle()).data;
  if (updated.kind === "post") {
    await admin.from("post_boosts").insert({ post_id: updated.ref_id, user_id: updated.owner_id, source: "paid", ends_at: ends });
  }
  return updated;
}

export async function handlePromotionEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return false;
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== "promotion") return false;
  await activatePromotion(session);
  return true;
}

/** Ids currently promoted for a kind (newest first). Empty if the table isn't there yet. */
export async function promotedIds(kind: PromoKind): Promise<string[]> {
  if (!isPromoKind(kind)) return [];
  const { data, error } = await createAdminClient()
    .from("boosts")
    .select("ref_id")
    .eq("kind", kind)
    .eq("status", "active")
    .gt("ends_at", new Date().toISOString())
    .order("starts_at", { ascending: false })
    .limit(20);
  if (error) return [];
  return [...new Set((data ?? []).map((r) => r.ref_id as string))];
}

export type MyPromotion = { id: string; kind: PromoKind | "premium_post"; label: string; title: string; href: string; endsAt: string };
const KIND_LABEL: Record<string, string> = { post: "Post", listing: "Listing", live: "Live", profile: "Profile & press kit", service: "Service", group: "Group", premium_post: "Post (Premium boost)" };

/** What this member is promoting right now (paid boosts and their monthly Premium post boost), soonest to end first. */
export async function myPromotions(userId: string): Promise<MyPromotion[]> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const [paid, premium, me] = await Promise.all([
    admin.from("boosts").select("id, kind, ref_id, ends_at").eq("owner_id", userId).eq("status", "active").gt("ends_at", nowIso).order("ends_at").limit(20),
    admin.from("post_boosts").select("id, post_id, ends_at").eq("user_id", userId).gt("ends_at", nowIso).order("ends_at").limit(5),
    admin.from("profiles").select("username").eq("id", userId).maybeSingle(),
  ]);
  const username = (me.data?.username as string) ?? null;
  const rows = [
    ...((paid.error ? [] : paid.data) ?? []).map((b) => ({ id: b.id as string, kind: b.kind as PromoKind, ref: b.ref_id as string, endsAt: b.ends_at as string })),
    ...((premium.error ? [] : premium.data) ?? []).map((b) => ({ id: b.id as string, kind: "premium_post" as const, ref: b.post_id as string, endsAt: b.ends_at as string })),
  ];
  const ids = (k: string) => rows.filter((r) => r.kind === k || (k === "post" && r.kind === "premium_post")).map((r) => r.ref);
  const pick = async (table: string, cols: string, list: string[]) => (list.length ? ((await admin.from(table).select(cols).in("id", list)).data ?? []) as unknown as Record<string, unknown>[] : []);
  const [posts, listings, services, groups, lives] = await Promise.all([
    pick("posts", "id, body, audio_title", ids("post")), pick("marketplace_listings", "id, title", ids("listing")), pick("service_listings", "id, title", ids("service")),
    pick("grid_groups", "id, name, slug", ids("group")), pick("live_streams", "id, title", ids("live")),
  ]);
  const find = (list: Record<string, unknown>[], id: string) => list.find((x) => x.id === id);
  const short = (t: unknown) => { const s = String(t ?? "").replace(/\s+/g, " ").trim(); return s.length > 60 ? `${s.slice(0, 57)}…` : s; };
  return rows.map((r) => {
    let title = "", href = "/boost";
    if (r.kind === "profile") { title = "Your profile and press kit"; href = username ? `/u/${username}` : "/epk"; }
    else if (r.kind === "post" || r.kind === "premium_post") { const p = find(posts, r.ref); title = short(p?.audio_title || p?.body) || "Your post"; href = `/post/${r.ref}`; }
    else if (r.kind === "listing") { title = short(find(listings, r.ref)?.title) || "Your listing"; href = `/marketplace/gear/${r.ref}`; }
    else if (r.kind === "service") { title = short(find(services, r.ref)?.title) || "Your service"; href = `/services/${r.ref}`; }
    else if (r.kind === "group") { const g = find(groups, r.ref); title = short(g?.name) || "Your group"; href = `/groups/${(g?.slug as string) ?? r.ref}`; }
    else if (r.kind === "live") { title = short(find(lives, r.ref)?.title) || "Your live"; href = `/live/${r.ref}`; }
    return { id: r.id, kind: r.kind, label: KIND_LABEL[r.kind] ?? "Promotion", title, href, endsAt: r.endsAt };
  }).sort((a, b) => a.endsAt.localeCompare(b.endsAt));
}
