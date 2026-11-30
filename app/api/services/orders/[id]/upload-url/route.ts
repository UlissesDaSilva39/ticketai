import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_BYTES = 50 * 1024 * 1024;
const EXT: Record<string, string> = {
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
  "audio/aiff": "aiff",
  "audio/x-aiff": "aiff",
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "text/plain": "txt",
};

// POST /api/services/orders/<id>/upload-url { contentType, size, name }:
// a one-time signed upload link into this order's private folder (buyer or seller only).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`svc-upload:${user.id}`, 40, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const admin = createAdminClient();
  const { data: o } = await admin.from("service_orders").select("seller_id, buyer_id, status").eq("id", id).maybeSingle();
  if (!o || (o.seller_id !== user.id && o.buyer_id !== user.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (["pending_payment", "completed", "cancelled", "refunded"].includes(o.status)) return NextResponse.json({ error: "Files can't be added to this order now." }, { status: 409 });
  const b = await req.json().catch(() => ({}));
  const contentType = String(b.contentType ?? "");
  const ext = EXT[contentType] ?? (String(b.name ?? "").toLowerCase().endsWith(".zip") ? "zip" : null);
  if (!ext) return NextResponse.json({ error: "Upload audio (WAV, MP3, AIFF, FLAC), ZIP, PDF, JPG, PNG or TXT." }, { status: 400 });
  if (!(Number(b.size) > 0) || Number(b.size) > MAX_BYTES) return NextResponse.json({ error: "Files can be up to 50 MB. For bigger sessions, share a ZIP link in a message." }, { status: 400 });
  const path = `orders/${id}/${user.id}/${randomUUID()}.${ext}`;
  const { data, error } = await admin.storage.from("service-files").createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: "Uploads are being set up. Please try again soon." }, { status: 500 });
  return NextResponse.json({ bucket: "service-files", path, token: data.token });
}
