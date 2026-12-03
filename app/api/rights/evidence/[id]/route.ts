import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isKind } from "@/lib/rights/core";
import { currentUser, loadAsset, UUID } from "@/lib/rights/server";

export const dynamic = "force-dynamic";

// GET /api/rights/evidence/<id> : open an evidence file (owner, listed members and admins only), via a 5-minute link.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const admin = createAdminClient();
  const { data: e } = await admin.from("rights_evidence").select("asset_type, asset_id, url, file_path").eq("id", id).maybeSingle();
  if (!e || !isKind(e.asset_type) || !(await loadAsset(e.asset_type, e.asset_id, user.id))) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (e.url) return NextResponse.redirect(e.url);
  const { data } = await admin.storage.from("rights-evidence").createSignedUrl(e.file_path, 300);
  if (!data?.signedUrl) return NextResponse.json({ error: "File not available." }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
