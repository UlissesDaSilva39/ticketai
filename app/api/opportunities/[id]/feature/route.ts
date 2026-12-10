import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { FeatureError, startFeature } from "@/lib/opportunities/feature";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/opportunities/:id/feature { plan: "7d" | "14d" | "30d" } : pay to pin your job post at the top of Jobs.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`feature:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  try {
    const url = await startFeature({ id: user.id, email: user.email }, id, b.plan, req.headers.get("origin") ?? new URL(req.url).origin);
    return NextResponse.json({ url });
  } catch (e) {
    if (e instanceof FeatureError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[feature]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
