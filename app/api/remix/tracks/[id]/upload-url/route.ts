import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { REMIX_BUCKET } from "@/lib/remix/terms";
import { hasStems, loadTrack } from "@/lib/remix/server";
import { AUDIO_EXT, signedIn } from "@/lib/remix/route-helpers";

// POST /api/remix/tracks/:id/upload-url { kind: "preview"|"stem"|"remix", contentType, size }
// Owner uploads the preview and stems; a remixer who has the stems uploads their remix.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`remix-upload:${u.id}`, 60, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const kind = b.kind;
  if (kind !== "preview" && kind !== "stem" && kind !== "remix") return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  const t = await loadTrack(id);
  if (!t) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const isOwner = t.owner_id === u.id;
  if (kind !== "remix" && !isOwner) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (kind === "remix" && (isOwner || t.status !== "open" || !(await hasStems(id, u.id)))) return NextResponse.json({ error: "Get the stems first." }, { status: 403 });
  const ext = AUDIO_EXT[String(b.contentType ?? "")];
  if (!ext || (ext === "zip" && kind !== "stem")) return NextResponse.json({ error: kind === "stem" ? "Upload a WAV, MP3, FLAC, M4A, OGG or ZIP file." : "Upload a WAV, MP3, FLAC, M4A or OGG file." }, { status: 400 });
  const max = kind === "stem" ? 200 : 100;
  if (!(Number(b.size) > 0) || Number(b.size) > max * 1024 * 1024) return NextResponse.json({ error: `Files can be up to ${max} MB.` }, { status: 400 });
  const path = `${id}/${kind}/${u.id}/${randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from(REMIX_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: "Uploads are being set up. Try again soon." }, { status: 503 });
  return NextResponse.json({ bucket: REMIX_BUCKET, path, token: data.token });
}
