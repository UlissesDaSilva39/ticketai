import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { takeUploadUrl } from "@/lib/compose/library-server";
import { UUID, fail, signedInUser } from "@/lib/compose/library-routes";

const EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/flac": "flac", "audio/x-flac": "flac" };

// POST /api/compose/wanted/:rid/upload { contentType, size } : one-time private upload link for your take.
export async function POST(req: NextRequest, { params }: { params: Promise<{ rid: string }> }) {
  const { rid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(rid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-take-up:${u.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const ext = EXT[String(b.contentType ?? "")];
  if (!ext) return NextResponse.json({ error: "Upload an MP3, WAV, M4A, AAC, OGG or FLAC file." }, { status: 400 });
  if (!(Number(b.size) > 0) || Number(b.size) > 50 * 1024 * 1024) return NextResponse.json({ error: "Takes can be up to 50 MB." }, { status: 400 });
  try { return NextResponse.json(await takeUploadUrl(u.id, rid, ext)); } catch (e) { return fail(e, "compose/wanted/upload"); }
}
