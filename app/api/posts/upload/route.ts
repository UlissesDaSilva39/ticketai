import { NextRequest } from "next/server";
import { secureUpload } from "@/lib/security/upload";

export const dynamic = "force-dynamic";

// POST /api/posts/upload (older upload route, kept for compatibility): images only, through
// GRID's secure upload (log-in first, size limit, real file type checked from its bytes,
// metadata stripped, safe file name in the member's own folder).
export async function POST(req: NextRequest) {
  return secureUpload(req, { name: "upload-post", allow: ["image"], maxBytes: 5 * 1024 * 1024, bucket: "chat-attachments", folder: "posts" });
}
