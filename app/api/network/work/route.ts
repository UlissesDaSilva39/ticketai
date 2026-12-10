import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { networkStats, workWithNetwork } from "@/lib/network/work";
import { featuredOpportunities } from "@/lib/opportunities/feature";

export const dynamic = "force-dynamic";

// GET /api/network/work : people you can work with (and how), your GRID numbers, and featured job posts.
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`network-work:${user.id}`, 60, 60_000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const fail = <T,>(fallback: T) => (e: unknown) => { console.error("[network/work]", e instanceof Error ? e.message : e); return fallback; };
  const [cards, stats, featured] = await Promise.all([
    workWithNetwork(user.id).catch(fail([])),
    networkStats(user.id).catch(fail({ earnedPence: 0, requests: 0, views: 0 })),
    featuredOpportunities(3).catch(fail([])),
  ]);
  return NextResponse.json({ cards, stats, featured: featured.map((o) => ({ id: o.id, title: o.title, org: o.org, category: o.category, location: o.location, compensation: o.compensation })) }, { headers: { "cache-control": "no-store" } });
}
