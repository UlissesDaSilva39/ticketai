import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { isKind } from "@/lib/rights/core";
import { currentUser, loadAsset } from "@/lib/rights/server";

export const dynamic = "force-dynamic";
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "text/plain": "txt", "application/zip": "zip", "application/x-zip-compressed": "zip" };

// POST /api/rights/<kind>/<id>/upload-url { contentType, size } : a one-time upload link into the private evidence store.
export async function POST(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isKind(kind)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!rateLimit(`rights-upload:${user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const d = await loadAsset(kind, id, user.id);
  if (!d || (!d.owner && !d.listed)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const ext = EXT[String(b.contentType ?? "")];
  if (!ext) return NextResponse.json({ error: "Upload a PDF, JPG, PNG, TXT or ZIP." }, { status: 400 });
  if (!(Number(b.size) > 0) || Number(b.size) > 25 * 1024 * 1024) return NextResponse.json({ error: "Files can be up to 25 MB." }, { status: 400 });
  const path = `${kind}/${id}/${user.id}/${randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from("rights-evidence").createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: "Uploads are being set up. You can add a link instead." }, { status: 503 });
  return NextResponse.json({ bucket: "rights-evidence", path, token: data.token });
}
