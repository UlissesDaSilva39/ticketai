"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, RefreshCw } from "lucide-react";
import { uploadMedia, validateFile } from "@/components/grid/media";

export type EditMediaValue = { image_url: string | null; video_url: string | null };

/**
 * Edit post: add, change or remove the post's photo or video.
 * On a track post (has audio) the photo is the album cover, so only photos are offered.
 * Files upload straight away (same checks and limits as the composer); the post only
 * changes when "Save changes" is pressed.
 */
export default function EditMedia({
  postId,
  hasAudio,
  value,
  onChange,
  onBusy,
}: {
  postId: string;
  hasAudio: boolean;
  value: EditMediaValue;
  onChange: (v: EditMediaValue) => void;
  onBusy: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = hasAudio ? "album cover" : "photo or video";
  const has = !!(value.image_url || value.video_url);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (hasAudio && !file.type.startsWith("image/")) return setError("Album covers must be a photo (JPG, PNG, WebP…).");
    const problem = await validateFile(file);
    if (problem) return setError(problem);
    setBusy(true);
    onBusy(true);
    try {
      const up = await uploadMedia(file);
      onChange(up.kind === "video" ? { image_url: null, video_url: up.url } : { image_url: up.url, video_url: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setBusy(false);
      onBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const btn = "inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold transition-colors border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-50";
  return (
    <div className="mt-2 rounded-xl border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50 p-3" data-testid="edit-media">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">{hasAudio ? "Album cover" : "Photo / video"}</p>
      <div className="flex items-center gap-3">
        {value.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value.image_url} alt="" data-testid="edit-media-preview" className="w-20 h-20 rounded-lg object-cover bg-gray-100 dark:bg-zinc-800 flex-shrink-0" />
        ) : value.video_url ? (
          <video src={value.video_url} muted playsInline preload="metadata" data-testid="edit-media-preview" className="w-20 h-20 rounded-lg object-cover bg-black flex-shrink-0" />
        ) : null}
        <div className="flex flex-wrap gap-2">
          {busy ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> Uploading…</span>
          ) : has ? (
            <>
              <button type="button" className={btn} onClick={() => input.current?.click()} data-testid="edit-media-change"><RefreshCw className="w-3.5 h-3.5" aria-hidden /> Change {label}</button>
              <button type="button" className={btn} onClick={() => onChange({ image_url: null, video_url: null })} data-testid="edit-media-remove"><Trash2 className="w-3.5 h-3.5" aria-hidden /> Remove</button>
            </>
          ) : (
            <button type="button" className={btn} onClick={() => input.current?.click()} data-testid="edit-media-add"><ImagePlus className="w-3.5 h-3.5" aria-hidden /> Add {label}</button>
          )}
        </div>
      </div>
      <input
        ref={input}
        id={`edit-media-${postId}`}
        type="file"
        hidden
        accept={hasAudio ? "image/jpeg,image/png,image/webp,image/gif,image/avif" : "image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime"}
        onChange={(e) => pick(e.target.files?.[0])}
        data-testid="edit-media-input"
      />
      {error && <p role="alert" className="text-xs text-red-600 mt-2">{error}</p>}
    </div>
  );
}
