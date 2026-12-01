import { NextRequest } from "next/server";
import { secureUpload } from "@/lib/security/upload";

export const dynamic = "force-dynamic";

// POST /api/upload/track  (form: file)
// Audio only (MP3, WAV, FLAC, OGG, M4A/AAC, AIFF), max 20MB, checked by content.
export async function POST(req: NextRequest) {
  return secureUpload(req, { name: "upload-track", allow: ["audio"], maxBytes: 20 * 1024 * 1024, bucket: "chat-attachments", folder: "tracks" });
}
