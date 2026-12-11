"use client";
// Uploads a file to a Supabase signed upload URL with real progress, a stall check and cancel.
// Same request as supabase-js uploadToSignedUrl (PUT, multipart form with cacheControl + file),
// sent with XMLHttpRequest because fetch can't report upload progress.
import { createClient } from "@/lib/supabase/client";
import { STALL_MS } from "./progress";

export type UploadResult = { ok: true } | { ok: false; reason: "stalled" | "cancelled" | "network" | "rejected"; message?: string };
export type UploadHandle = { done: Promise<UploadResult>; cancel: () => void };

export async function signedUpload(bucket: string, path: string, token: string, file: File, onProgress: (loaded: number, total: number) => void, stallMs = STALL_MS): Promise<UploadHandle> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const access = (await createClient().auth.getSession().catch(() => null))?.data.session?.access_token;
  const clean = path.replace(/^\/|\/$/g, "").replace(/\/+/g, "/");
  const url = `${base}/storage/v1/object/upload/sign/${bucket}/${clean}?token=${encodeURIComponent(token)}`;
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", file);

  const xhr = new XMLHttpRequest();
  let settle: (r: UploadResult) => void = () => undefined;
  const done = new Promise<UploadResult>((resolve) => (settle = resolve));
  let timer: ReturnType<typeof setTimeout> | null = null;
  let finished = false;
  const finish = (r: UploadResult) => {
    if (finished) return;
    finished = true;
    if (timer) clearTimeout(timer);
    settle(r);
  };
  // No bytes moving for `stallMs`: stop and say so (instead of spinning forever).
  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      finish({ ok: false, reason: "stalled" });
      xhr.abort();
    }, stallMs);
  };
  xhr.upload.onprogress = (e) => {
    arm();
    onProgress(e.loaded, e.lengthComputable ? e.total : file.size);
  };
  // Upload body sent; the server is now storing the file. Give it time, but not forever.
  xhr.upload.onload = () => arm();
  xhr.onload = () => {
    if (xhr.status >= 200 && xhr.status < 300) return finish({ ok: true });
    let message: string | undefined;
    try {
      const j = JSON.parse(xhr.responseText || "{}");
      message = j.message || j.error;
    } catch {
      /* not JSON */
    }
    finish({ ok: false, reason: "rejected", message });
  };
  xhr.onerror = () => finish({ ok: false, reason: "network" });
  xhr.onabort = () => finish({ ok: false, reason: "cancelled" });
  xhr.open("PUT", url);
  xhr.setRequestHeader("apikey", key);
  xhr.setRequestHeader("Authorization", `Bearer ${access ?? key}`);
  xhr.setRequestHeader("x-upsert", "false");
  arm();
  xhr.send(body);
  return { done, cancel: () => { finish({ ok: false, reason: "cancelled" }); xhr.abort(); } };
}
