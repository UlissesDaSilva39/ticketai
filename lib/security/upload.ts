// Shared secure upload handler used by the /api/upload/* routes.
// Order matters: log-in check and size check happen BEFORE the file is read,
// then the real file type is checked from its bytes, metadata is stripped from
// images, and the file is stored under the user's own folder with a safe name.
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { validateUpload, type FileKind } from "@/lib/security/file-validation";
import { apiError } from "@/lib/security/api-error";

export type UploadOptions = {
  allow: FileKind[];
  maxBytes: number;
  bucket: string;
  /** Folder inside the user's own folder, e.g. "tracks". Only a-z, 0-9 and dashes are kept. */
  folder?: string;
  /** "user" stores with the member's own session (storage RLS applies); "admin" uses the service key. */
  client?: "user" | "admin";
  /** Name used for rate limiting, e.g. "upload-avatar". */
  name: string;
};

const safe = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);

export async function secureUpload(req: NextRequest, o: UploadOptions, labelFrom?: (form: FormData) => string) {
  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

    const rl = await rateLimitShared(`${o.name}:${user.id}`, 60, 60 * 60 * 1000);
    if (!rl.ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });

    // Reject oversized requests before reading the body (multipart adds a little overhead).
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > o.maxBytes + 64 * 1024) return NextResponse.json({ error: `File must be under ${Math.round(o.maxBytes / 1024 / 1024)}MB.` }, { status: 413 });

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });

    const bytes = new Uint8Array(await file.arrayBuffer());
    const v = validateUpload({ bytes, name: file.name, type: file.type, size: file.size }, { allow: o.allow, maxBytes: o.maxBytes });
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: v.status });

    const prefix = labelFrom ? safe(labelFrom(form!)) : "";
    const rand = crypto.randomUUID().slice(0, 8);
    const path = `${user.id}/${o.folder ? safe(o.folder) + "/" : ""}${prefix ? prefix + "-" : ""}${Date.now()}-${rand}.${v.file.ext}`;

    const storage = (o.client === "admin" ? createAdminClient() : (supabase as unknown as SupabaseClient)).storage.from(o.bucket);
    const { error } = await storage.upload(path, v.file.bytes, { contentType: v.file.mime, cacheControl: "3600", upsert: false });
    if (error) return apiError(error, `upload ${o.bucket}`);

    const { data: pub } = storage.getPublicUrl(path);
    return NextResponse.json({ url: pub.publicUrl });
  } catch (e) {
    return apiError(e, `upload ${o.bucket}`);
  }
}
