import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkOwner } from "@/lib/link/auth";
import { safeUrl } from "@/lib/link/core";
import { clean } from "@/lib/support/input";

export const dynamic = "force-dynamic";

// PUT /api/link/me: save your GRID Link settings.
export async function PUT(req: NextRequest) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const b = await req.json().catch(() => ({}));
  const featuredRaw = clean(b.featured_url, 500);
  const featured_url = featuredRaw ? safeUrl(featuredRaw) : null;
  if (featuredRaw && !featured_url) return NextResponse.json({ error: "The featured link must be a web address (https://…)." }, { status: 400 });
  const row = {
    user_id: gate.user.id,
    enabled: b.enabled !== false,
    headline: clean(b.headline, 120) || null,
    featured_url,
    featured_title: clean(b.featured_title, 80) || null,
    show_events: b.show_events !== false,
    show_products: b.show_products !== false,
    ai_enabled: b.ai_enabled !== false,
    ai_notes: clean(b.ai_notes, 2000) || null,
    collect_emails: b.collect_emails !== false,
    updated_at: new Date().toISOString(),
  };
  const { error } = await createAdminClient().from("link_pages").upsert(row, { onConflict: "user_id" });
  if (error) {
    console.error("[link-me]", error.message);
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
