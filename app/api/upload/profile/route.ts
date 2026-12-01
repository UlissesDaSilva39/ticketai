import { NextRequest } from "next/server";
import { secureUpload } from "@/lib/security/upload";

export const dynamic = "force-dynamic";

// POST /api/upload/profile  (form: file, kind=avatar|cover)
// Images only (JPEG, PNG, GIF, WebP), max 5MB, checked by content; photo location data removed.
export async function POST(req: NextRequest) {
  return secureUpload(req, { name: "upload-profile", allow: ["image"], maxBytes: 5 * 1024 * 1024, bucket: "chat-attachments" }, (form) => (form.get("kind") === "cover" ? "cover" : "avatar"));
}
