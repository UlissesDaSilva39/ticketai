import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { FEATURE_PLANS } from "@/lib/opportunities/feature";

export const dynamic = "force-dynamic";

// GET /api/opportunities/mine : your own job posts (newest first) and whether each is featured.
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const run = (cols: string) => admin.from("opportunities").select(cols).eq("created_by", user.id).order("created_at", { ascending: false }).limit(20);
  let r = await run("id, title, category, deadline, created_at, featured_until");
  const canFeature = !r.error;
  if (r.error) r = await run("id, title, category, deadline, created_at");
  const now = Date.now();
  const posts = ((r.data ?? []) as unknown as Record<string, unknown>[]).map((o) => ({
    id: o.id as string, title: o.title as string, category: (o.category as string) ?? null, deadline: (o.deadline as string) ?? null,
    featuredUntil: o.featured_until && new Date(o.featured_until as string).getTime() > now ? (o.featured_until as string) : null,
  }));
  return NextResponse.json({ posts, canFeature, plans: FEATURE_PLANS }, { headers: { "cache-control": "no-store" } });
}
