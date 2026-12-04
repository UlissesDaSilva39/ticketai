import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { mySellables } from "@/lib/posts/shop-server";
import { SUBMISSION_PRICE } from "@/lib/submissions/catalog";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// GET /api/messages/deal?userId=<id>: what the other person in a chat sells on GRID
// (services, beats/merch/gear, licences, next event, Backstage, paid demos).
// Public shop information only; nothing for blocked members.
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`msg-deal:${user.id}`, 60, 60_000).ok) return NextResponse.json({ error: "Slow down" }, { status: 429 });
  const userId = req.nextUrl.searchParams.get("userId") ?? "";
  if (!UUID.test(userId) || userId === user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if ((await hiddenUserIds(user.id)).includes(userId)) return NextResponse.json({ empty: true });

  const admin = createAdminClient();
  const [sell, { data: tiers }, { data: reviewer }, { data: profile }] = await Promise.all([
    mySellables(userId),
    admin.from("backstage_tiers").select("price_pence").eq("artist_id", userId).eq("active", true).order("price_pence").limit(1),
    admin.from("reviewers").select("active, accepts_demos, accepts_messages").eq("user_id", userId).maybeSingle(),
    admin.from("profiles").select("username").eq("id", userId).maybeSingle(),
  ]);
  const byRating = <T extends { proof: string | null; pricePence: number | null }>(xs: T[]) => [...xs].sort((a, b) => Number(!!b.proof) - Number(!!a.proof) || (a.pricePence ?? 1e9) - (b.pricePence ?? 1e9));
  const body = {
    services: byRating(sell.service).slice(0, 2),
    products: byRating([...sell.listing, ...sell.merch, ...sell.gear]).slice(0, 3),
    licences: byRating(sell.licence).slice(0, 2),
    event: sell.event[0] ?? null,
    backstage: tiers?.length && profile?.username ? { fromPence: tiers[0].price_pence, href: `/backstage/${profile.username}` } : null,
    demo: reviewer?.active && reviewer.accepts_demos ? { pence: SUBMISSION_PRICE.demo, href: `/submit?to=${userId}&kind=demo` } : null,
    shopHref: profile?.username ? `/u/${profile.username}` : null,
  };
  const empty = !body.services.length && !body.products.length && !body.licences.length && !body.event && !body.backstage && !body.demo;
  return NextResponse.json({ ...body, empty }, { headers: { "cache-control": "no-store" } });
}
