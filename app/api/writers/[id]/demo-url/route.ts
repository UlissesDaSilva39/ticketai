import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { DEMO_BUCKET } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

const EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/flac": "flac", "audio/x-flac": "flac" };

// POST /api/writers/:id/demo-url { contentType, size } : one-time upload link into the private demos store.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-upload:${g.user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const ext = EXT[String(b.contentType ?? "")];
  if (!ext) return NextResponse.json({ error: "Upload an MP3, WAV, M4A, AAC, OGG or FLAC file." }, { status: 400 });
  if (!(Number(b.size) > 0) || Number(b.size) > 50 * 1024 * 1024) return NextResponse.json({ error: "Demos can be up to 50 MB." }, { status: 400 });
  const path = `${id}/${g.user.id}/${randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from(DEMO_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: "Demo uploads are being set up. Try again soon." }, { status: 503 });
  return NextResponse.json({ bucket: DEMO_BUCKET, path, token: data.token });
}
