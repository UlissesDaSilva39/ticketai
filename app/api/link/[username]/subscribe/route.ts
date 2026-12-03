import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { EMAIL, clean, looksLikeBot } from "@/lib/support/input";

export const dynamic = "force-dynamic";

// POST /api/link/<username>/subscribe { email, consent }: a fan joins an artist's email list.
export async function POST(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const ip = clientIp(req.headers);
  if (!(await rateLimitShared(`link-sub:${ip}`, 10, 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Too many tries. Please try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (looksLikeBot(b)) return NextResponse.json({ ok: true });
  const email = clean(b.email, 254).toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (b.consent !== true) return NextResponse.json({ error: "Please tick the box to agree." }, { status: 400 });

  const admin = createAdminClient();
  const { username } = await params;
  const { data: p } = await admin.from("profiles").select("id, is_public").ilike("username", clean(username, 60)).maybeSingle();
  if (!p || p.is_public === false) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  const { data: page } = await admin.from("link_pages").select("collect_emails, enabled").eq("user_id", p.id).maybeSingle();
  if (page && (!page.enabled || !page.collect_emails)) return NextResponse.json({ error: "This artist isn't collecting emails right now." }, { status: 403 });

  const { error } = await admin.from("link_subscribers").upsert({ page_user_id: p.id, email }, { onConflict: "page_user_id,email", ignoreDuplicates: true });
  if (error) {
    console.error("[link-sub]", error.message);
    return NextResponse.json({ error: "That didn't work. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
