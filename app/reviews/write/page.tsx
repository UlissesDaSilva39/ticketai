import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canEdit, firstName, isReviewKind } from "@/lib/reviews/core";
import { reviewableOrder } from "@/lib/reviews/orders";
import WriteReview from "@/components/reviews/WriteReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leave a review | GRID" };

// /reviews/write?kind=gear&id=<order>&stars=5   (stars comes from the one-tap email)
export default async function WriteReviewPage({ searchParams }: { searchParams: Promise<{ kind?: string; id?: string; stars?: string }> }) {
  const { kind, id, stars } = await searchParams;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/reviews/write?kind=${kind ?? ""}&id=${id ?? ""}${stars ? `&stars=${stars}` : ""}`)}`);
  const wrap = (b: React.ReactNode) => <div className="bg-gray-50 dark:bg-gray-950 min-h-[calc(100vh-56px)] px-4 py-8"><div className="mx-auto max-w-lg">{b}</div></div>;
  const o = isReviewKind(kind) && id ? await reviewableOrder(user.id, kind, id) : null;
  if (!o) return wrap(<p className="text-gray-700 dark:text-gray-300">This order can&apos;t be reviewed (yet). Orders can be reviewed once they&apos;re complete, for up to 60 days. <Link href="/reviews/mine" className="font-bold text-emerald-700">See what you can review</Link></p>);
  if (o.kind === "service" && o.direction === "buyer_to_seller") redirect(`/services/orders/${o.id}`);
  const admin = createAdminClient();
  const otherId = o.direction === "buyer_to_seller" ? o.sellerId : o.buyerId;
  const [{ data: p }, { data: existing }] = await Promise.all([
    admin.from("profiles").select("full_name, username").eq("id", otherId).maybeSingle(),
    admin.from("reviews").select("rating, tags, body, created_at").eq("order_kind", o.kind).eq("order_id", o.id).eq("direction", o.direction).eq("reviewer_id", user.id).maybeSingle(),
  ]);
  if (existing && !canEdit(existing.created_at as string)) return wrap(<p className="text-gray-700 dark:text-gray-300">You&apos;ve already reviewed this order. Reviews can be edited for 48 hours. <Link href="/reviews/mine?tab=written" className="font-bold text-emerald-700">Your reviews</Link></p>);
  const s = Number(stars);
  const initial = existing ? { rating: Number(existing.rating), tags: (existing.tags as string[]) ?? [], body: (existing.body as string) ?? "" } : { rating: Number.isInteger(s) && s >= 1 && s <= 5 ? s : 0, tags: [], body: "" };
  const name = (p?.full_name && !String(p.full_name).includes("@") ? String(p.full_name) : null) ?? firstName(null, p?.username as string | null);
  return wrap(<WriteReview kind={o.kind} orderId={o.id} direction={o.direction} title={o.title} otherName={name} initial={initial} editing={!!existing} />);
}
