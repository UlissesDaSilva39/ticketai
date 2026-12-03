import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { EVIDENCE_KINDS, isKind, safeHttps } from "@/lib/rights/core";
import { currentUser, loadAsset } from "@/lib/rights/server";

export const dynamic = "force-dynamic";

// POST /api/rights/<kind>/<id>/evidence { kind, description, url? , file_path? } : add evidence (owner or a listed member).
export async function POST(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isKind(kind)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const d = await loadAsset(kind, id, user.id);
  if (!d || (!d.owner && !d.listed)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (d.evidence.length >= 20) return NextResponse.json({ error: "Up to 20 pieces of evidence per record." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const ek = EVIDENCE_KINDS.find((e) => e.id === b.kind)?.id;
  if (!ek) return NextResponse.json({ error: "Pick what kind of evidence this is." }, { status: 400 });
  const url = b.url ? safeHttps(b.url) : null;
  if (b.url && !url) return NextResponse.json({ error: "Links must start with https://" }, { status: 400 });
  // Uploaded files must be in this record's folder, uploaded by this member.
  const file_path = typeof b.file_path === "string" && b.file_path.startsWith(`${kind}/${id}/${user.id}/`) && /^[a-z]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png|txt|zip)$/.test(b.file_path) ? b.file_path : null;
  if (!url && !file_path) return NextResponse.json({ error: "Upload a file or add a link." }, { status: 400 });
  const description = typeof b.description === "string" ? b.description.trim().slice(0, 300) || null : null;
  const { error } = await createAdminClient().from("rights_evidence").insert({ asset_type: kind, asset_id: id, kind: ek, description, url, file_path, added_by: user.id, last_actor: user.id });
  if (error) return NextResponse.json({ error: "Couldn't save the evidence." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
