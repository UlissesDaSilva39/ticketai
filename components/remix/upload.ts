"use client";
import { createClient } from "@/lib/supabase/client";

export const post = (url: string, body: unknown, method = "POST") => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);

/** One-time upload link from GRID, then straight to private storage. */
export async function uploadFile(trackId: string, kind: "preview" | "stem" | "remix", file: File): Promise<{ path?: string; error?: string }> {
  const r = await post(`/api/remix/tracks/${trackId}/upload-url`, { kind, contentType: file.type || (file.name.endsWith(".zip") ? "application/zip" : ""), size: file.size });
  const t = r ? await r.json().catch(() => ({})) : {};
  if (!r?.ok) return { error: t.error || "Couldn't start the upload." };
  const { error } = await createClient().storage.from(t.bucket).uploadToSignedUrl(t.path, t.token, file, { contentType: file.type || "application/octet-stream" });
  return error ? { error: "The upload failed. Try again." } : { path: t.path };
}
