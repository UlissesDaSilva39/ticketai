import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { tidyBody } from "@/lib/orgs/contracts";
import { UUID } from "@/lib/orgs/calendar";
import { orgGate } from "@/lib/orgs/gate";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/contracts/<kid>/versions { body, note } : save the edit as a new version (members and up).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; kid: string }> }) {
  const { id, kid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(kid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const body = tidyBody(b.body);
  if (!body) return NextResponse.json({ error: "The contract is empty." }, { status: 400 });
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 300) || null : null;
  const admin = createAdminClient();
  const { data: k } = await admin.from("org_contracts").select("status, current_version").eq("id", kid).eq("org_id", g.m.org.id).maybeSingle();
  if (!k) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (k.status === "signed" || k.status === "cancelled") return NextResponse.json({ error: "This contract is signed or cancelled, so it can't be changed." }, { status: 409 });
  if (k.current_version > 0) {
    const { data: last } = await admin.from("org_contract_versions").select("body").eq("contract_id", kid).eq("version", k.current_version).maybeSingle();
    if (last?.body === body) return NextResponse.json({ error: "Nothing has changed since the last version." }, { status: 400 });
  }
  const version = k.current_version + 1;
  const { error } = await admin.from("org_contract_versions").insert({ org_id: g.m.org.id, contract_id: kid, version, body, note, author_id: g.user.id });
  if (error) return NextResponse.json({ error: /duplicate|unique/i.test(error.message) ? "Someone saved a new version at the same time. Reload and try again." : error.message.includes("CONTRACT_LOCKED") ? "This contract is signed or cancelled." : "Couldn't save." }, { status: 409 });
  // Editing a sent contract puts it back to draft (the sent version stays on record).
  await admin.from("org_contracts").update({ current_version: version, status: k.status === "sent" ? "draft" : k.status, updated_at: new Date().toISOString() }).eq("id", kid);
  return NextResponse.json({ ok: true, version });
}
