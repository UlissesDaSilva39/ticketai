import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canChangeMember, isRole, type Role } from "@/lib/orgs/core";
import { currentUser, logOrg, orgFor, UUID } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

async function load(id: string, userId: string) {
  const user = await currentUser();
  if (!user) return { res: NextResponse.json({ error: "Please log in." }, { status: 401 }) } as const;
  const m = await orgFor(id, user.id);
  if (!m || !UUID.test(userId)) return { res: NextResponse.json({ error: "Not found." }, { status: 404 }) } as const;
  const { data: t } = await createAdminClient().from("org_members").select("role, status").eq("org_id", m.org.id).eq("user_id", userId).maybeSingle();
  if (!t) return { res: NextResponse.json({ error: "Not found." }, { status: 404 }) } as const;
  return { user, m, target: t as { role: Role; status: string } } as const;
}
const ownerError = (msg: string) => (msg.includes("ORG_NEEDS_OWNER") ? "Make someone else the owner first." : "Couldn't save.");

// PATCH /api/orgs/<id>/members/<userId> { role } : change someone's role.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; userId: string }> }) {
  const { id, userId } = await params;
  const l = await load(id, userId);
  if ("res" in l) return l.res;
  const { role } = await req.json().catch(() => ({}));
  if (!isRole(role)) return NextResponse.json({ error: "Pick a role." }, { status: 400 });
  if (userId === l.user.id) return NextResponse.json({ error: "You can't change your own role. Ask another admin or owner." }, { status: 403 });
  if (!canChangeMember(l.m.role, l.target.role, role)) return NextResponse.json({ error: "You can't make that change." }, { status: 403 });
  const { error } = await createAdminClient().from("org_members").update({ role }).eq("org_id", l.m.org.id).eq("user_id", userId);
  if (error) return NextResponse.json({ error: ownerError(error.message) }, { status: 409 });
  await logOrg(l.m.org.id, l.user.id, "member.role", userId, { from: l.target.role, to: role });
  return NextResponse.json({ ok: true });
}

// DELETE /api/orgs/<id>/members/<userId> : remove someone (or yourself = leave).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; userId: string }> }) {
  const { id, userId } = await params;
  const l = await load(id, userId);
  if ("res" in l) return l.res;
  const self = userId === l.user.id;
  if (!self && !canChangeMember(l.m.role, l.target.role, null)) return NextResponse.json({ error: "You can't remove this person." }, { status: 403 });
  const { error } = await createAdminClient().from("org_members").delete().eq("org_id", l.m.org.id).eq("user_id", userId);
  if (error) return NextResponse.json({ error: ownerError(error.message) }, { status: 409 });
  await logOrg(l.m.org.id, l.user.id, self ? "member.leave" : "member.remove", self ? null : userId, { role: l.target.role });
  return NextResponse.json({ ok: true });
}
