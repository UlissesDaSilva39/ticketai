import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { can, ORG_KINDS } from "@/lib/orgs/core";
import { currentUser, logOrg, orgFor } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// PATCH /api/orgs/<id> { name, kind, city } : admins and owners update the details.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const m = await orgFor((await params).id, user.id);
  if (!m) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!can(m.role, "manage_org")) return NextResponse.json({ error: "Only admins and owners can change this." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const name = typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ").slice(0, 80) : m.org.name;
  if (name.length < 2) return NextResponse.json({ error: "Give your organisation a name." }, { status: 400 });
  const patch = { name, kind: ORG_KINDS.find((k) => k.id === b.kind)?.id ?? m.org.kind, city: typeof b.city === "string" ? b.city.trim().slice(0, 80) || null : m.org.city, updated_at: new Date().toISOString() };
  const { error } = await createAdminClient().from("orgs").update(patch).eq("id", m.org.id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  await logOrg(m.org.id, user.id, "org.update", null, patch);
  return NextResponse.json({ ok: true });
}

// DELETE /api/orgs/<id> { confirm: "<slug>" } : owners delete the organisation and everything in it.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const m = await orgFor((await params).id, user.id);
  if (!m) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!can(m.role, "delete_org")) return NextResponse.json({ error: "Only an owner can delete the organisation." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== m.org.slug) return NextResponse.json({ error: `Type ${m.org.slug} to confirm.` }, { status: 400 });
  const { error } = await createAdminClient().from("orgs").delete().eq("id", m.org.id);
  if (error) return NextResponse.json({ error: "Couldn't delete." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
