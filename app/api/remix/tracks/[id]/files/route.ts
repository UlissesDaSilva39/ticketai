import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";
import { loadTrack } from "@/lib/remix/server";
import { signedIn, text } from "@/lib/remix/route-helpers";

const pathOk = (id: string, kind: string, userId: string, path: string) =>
  new RegExp(`^${id}/${kind}/${userId}/[0-9a-f-]{36}\\.(mp3|wav|m4a|aac|ogg|flac|zip)$`).test(path);

async function ownerGuard(id: string) {
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const t = await loadTrack(id);
  if (!t || t.owner_id !== u.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return { u, t };
}

// POST /api/remix/tracks/:id/files { kind: "preview"|"stem", path, name? } (owner): save an uploaded file.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await ownerGuard(id);
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const path = String(b.path ?? "");
  const admin = createAdminClient();
  if (b.kind === "preview") {
    if (!pathOk(id, "preview", g.u.id, path) || path.endsWith(".zip")) return NextResponse.json({ error: "Upload the file first." }, { status: 400 });
    const { error } = await admin.from("remix_tracks").update({ preview_path: path, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return NextResponse.json({ error: "Couldn't save the preview." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  if (b.kind === "stem") {
    if (!pathOk(id, "stem", g.u.id, path)) return NextResponse.json({ error: "Upload the file first." }, { status: 400 });
    const { data: existing } = await admin.from("remix_stems").select("id").eq("track_id", id);
    if ((existing ?? []).length >= 24) return NextResponse.json({ error: "Up to 24 stems per track. Zip some together." }, { status: 400 });
    const name = text(b.name, 80) || "Stem";
    const { error } = await admin.from("remix_stems").insert({ track_id: id, name, file_path: path, created_at: new Date().toISOString() });
    if (error) return NextResponse.json({ error: "Couldn't save the stem." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Invalid file" }, { status: 400 });
}

// DELETE /api/remix/tracks/:id/files?stem=<id> (owner): remove a stem while nobody has bought it yet.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await ownerGuard(id);
  if (g instanceof NextResponse) return g;
  const stem = req.nextUrl.searchParams.get("stem") ?? "";
  if (!UUID.test(stem)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: sold } = await admin.from("remix_purchases").select("id").eq("track_id", id).eq("status", "paid").limit(1);
  if (sold?.length) return NextResponse.json({ error: "People already bought these stems, so they can't be removed. You can add more." }, { status: 409 });
  await admin.from("remix_stems").delete().eq("id", stem).eq("track_id", id);
  return NextResponse.json({ ok: true });
}
