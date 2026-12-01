import { NextRequest } from "next/server";
import { secureUpload } from "@/lib/security/upload";

export const dynamic = "force-dynamic";

// POST /api/upload/audio  (form: file) — event preview clips.
// Audio only (MP3, WAV, FLAC, OGG, M4A/AAC, AIFF), max 100MB, checked by content.
export async function POST(req: NextRequest) {
  return secureUpload(req, { name: "upload-audio", allow: ["audio"], maxBytes: 100 * 1024 * 1024, bucket: "event-previews", client: "admin" });
}
