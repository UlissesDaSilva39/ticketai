import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import { notifyServer } from "@/lib/notify-server";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { blockBetween } from "@/lib/privacy/blocks";
import { canChangeMember, isRole } from "@/lib/orgs/core";
import { currentUser, logOrg, orgFor, ownerIds } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/members { username, role } : invite a GRID member (admins and owners).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const m = await orgFor((await params).id, user.id);
  if (!m) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const role = isRole(b.role) ? b.role : "member";
  if (!canChangeMember(m.role, "viewer", role)) return NextResponse.json({ error: m.role === "admin" && role === "owner" ? "Only an owner can add another owner." : "Only admins and owners can invite people." }, { status: 403 });
  if (!(await rateLimitShared(`org-invite:${user.id}`, 50, 24 * 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Too many invitations today." }, { status: 429 });
  const username = typeof b.username === "string" ? b.username.trim().replace(/^@/, "") : "";
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(username)) return NextResponse.json({ error: "Type their GRID @username." }, { status: 400 });
  const admin = createAdminClient();
  const { data: person } = await admin.from("profiles").select("id, full_name, username").ilike("username", username).maybeSingle();
  if (!person) return NextResponse.json({ error: `No GRID member called @${username}.` }, { status: 404 });
  if (await blockBetween(user.id, person.id)) return NextResponse.json({ error: `You can't invite @${username}.` }, { status: 403 });
  const { data: existing } = await admin.from("org_members").select("status").eq("org_id", m.org.id).eq("user_id", person.id).maybeSingle();
  if (existing) return NextResponse.json({ error: existing.status === "active" ? "They're already in the team." : "They've already been invited." }, { status: 409 });
  // Seats: the best plan among the owners.
  const owners = await ownerIds(m.org.id);
  const seats = Math.max(...(await Promise.all(owners.map((o) => entitlement(o, "team_seats").then(Number)))), 3);
  const { count } = await admin.from("org_members").select("user_id", { count: "exact", head: true }).eq("org_id", m.org.id);
  if ((count ?? 0) >= seats) return NextResponse.json({ error: `This organisation has used all ${seats} seats. An owner can upgrade for more.`, upgrade: "/pro" }, { status: 402 });
  const { error } = await admin.from("org_members").insert({ org_id: m.org.id, user_id: person.id, role, status: "invited", invited_by: user.id });
  if (error) return NextResponse.json({ error: "Couldn't invite." }, { status: 500 });
  await logOrg(m.org.id, user.id, "member.invite", person.id, { role });
  await notifyServer({ userId: person.id, type: "messages", title: `You're invited to join ${m.org.name}`, body: `As ${role}. Accept or decline in GRID Business.`, href: "/workspace" }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
