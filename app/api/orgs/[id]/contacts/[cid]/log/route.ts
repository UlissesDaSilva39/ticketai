import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { LOG_KINDS, UUID } from "@/lib/orgs/crm";
import { orgGate } from "@/lib/orgs/gate";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/contacts/<cid>/log { kind, body } : log a call, email, meeting or note.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(cid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const kind = LOG_KINDS.find((k) => k.id === b.kind)?.id ?? "note";
  const body = typeof b.body === "string" ? b.body.trim().slice(0, 4000) : "";
  if (!body) return NextResponse.json({ error: "Write something first." }, { status: 400 });
  const admin = createAdminClient();
  const { data: c } = await admin.from("org_contacts").select("id").eq("id", cid).eq("org_id", g.m.org.id).maybeSingle();
  if (!c) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { error } = await admin.from("org_contact_log").insert({ org_id: g.m.org.id, contact_id: cid, author_id: g.user.id, kind, body });
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  if (kind !== "note") await admin.from("org_contacts").update({ last_contacted_at: new Date().toISOString() }).eq("id", cid);
  return NextResponse.json({ ok: true });
}
