import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkOwner } from "@/lib/link/auth";
import { safeUrl } from "@/lib/link/core";
import { clean } from "@/lib/support/input";

export const dynamic = "force-dynamic";

// PATCH /api/link/items/<id> { title?, url?, active? }: edit one of your links.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (typeof b.title === "string") {
    const t = clean(b.title, 80);
    if (!t) return NextResponse.json({ error: "Give the link a title." }, { status: 400 });
    patch.title = t;
  }
  if (typeof b.url === "string") {
    const u = safeUrl(clean(b.url, 500));
    if (!u) return NextResponse.json({ error: "That doesn't look like a web address (https://…)." }, { status: 400 });
    patch.url = u;
  }
  if (typeof b.active === "boolean") patch.active = b.active;
  if (!Object.keys(patch).length) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  const { error } = await createAdminClient().from("link_items").update(patch).eq("id", id).eq("user_id", gate.user.id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/link/items/<id>: remove one of your links (only your own).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const { error } = await createAdminClient().from("link_items").delete().eq("id", id).eq("user_id", gate.user.id);
  if (error) return NextResponse.json({ error: "Couldn't remove it." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
