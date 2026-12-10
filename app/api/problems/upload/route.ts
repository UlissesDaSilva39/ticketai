import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };
const MAX = 10 * 1024 * 1024;

// POST /api/problems/upload { contentType, size } -> a one-time upload link to the private evidence bucket.
// Photos are only shown to the buyer, the seller and the GRID team, through short-lived links.
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!rateLimit(`problem-upload:${user.id}`, 40, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const { contentType, size } = await req.json().catch(() => ({}));
  const ext = TYPES[String(contentType)];
  if (!ext) return NextResponse.json({ error: "Photos (JPG, PNG, WebP, HEIC) or PDF only." }, { status: 400 });
  if (!(Number(size) > 0) || Number(size) > MAX) return NextResponse.json({ error: "Each file must be under 10 MB." }, { status: 400 });
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from("problem-evidence").createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: "Could not start the upload." }, { status: 500 });
  return NextResponse.json({ bucket: "problem-evidence", path, token: data.token });
}
