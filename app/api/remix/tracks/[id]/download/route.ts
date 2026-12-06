import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";
import { hasStems, loadTrack, signed } from "@/lib/remix/server";
import { signedIn } from "@/lib/remix/route-helpers";

// GET /api/remix/tracks/:id/download?stem=<id> : short-lived download link (owner or stem buyer only).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  const stemId = req.nextUrl.searchParams.get("stem") ?? "";
  if (!UUID.test(id) || !UUID.test(stemId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const t = await loadTrack(id);
  if (!t || (t.owner_id !== u.id && !(await hasStems(id, u.id)))) return NextResponse.json({ error: "Get the stems first." }, { status: 403 });
  const { data: stem } = await createAdminClient().from("remix_stems").select("name, file_path").eq("id", stemId).eq("track_id", id).maybeSingle();
  if (!stem) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const ext = String(stem.file_path).split(".").pop();
  const name = `${String(t.title).replace(/[^\w\- ]+/g, "").slice(0, 60)} - ${String(stem.name).replace(/[^\w\- ]+/g, "").slice(0, 60)}.${ext}`;
  const url = await signed(stem.file_path as string, 300, name);
  if (!url) return NextResponse.json({ error: "Download isn't available right now. Try again." }, { status: 503 });
  return NextResponse.redirect(url);
}
