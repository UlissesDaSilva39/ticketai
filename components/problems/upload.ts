import { createClient } from "@/lib/supabase/client";

/** Uploads one evidence photo (or PDF) to the private bucket. Returns its storage path. */
export async function uploadEvidence(file: File): Promise<string> {
  const r = await fetch("/api/problems/upload", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ contentType: file.type, size: file.size }) });
  const t = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(t.error || "Could not start the upload.");
  const { error } = await createClient().storage.from(t.bucket).uploadToSignedUrl(t.path, t.token, file, { contentType: file.type });
  if (error) throw new Error("Upload failed. Please try again.");
  return t.path as string;
}
