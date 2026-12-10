import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { replyToReview, toggleHelpful } from "@/lib/reviews/server";

export const dynamic = "force-dynamic";

// POST /api/reviews/<id> { action: "reply", body } (the person reviewed) | { action: "helpful" } (anyone signed in)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Review not found." }, { status: 404 });
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!rateLimit(`review-act:${user.id}`, 60, 10 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (b.action === "reply") { const r = await replyToReview(user.id, id, b.body); return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status }); }
  if (b.action === "helpful") { const r = await toggleHelpful(user.id, id); return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: r.status }); }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
