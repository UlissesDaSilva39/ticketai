"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { MAX_PHOTOS } from "@/lib/problems/core";
import { uploadEvidence } from "./upload";

export type Picked = { path: string; preview: string | null; name: string };

/** Add up to 6 photos or PDFs as evidence. */
export default function PhotoPicker({ value, onChange, onError }: { value: Picked[]; onChange: (v: Picked[]) => void; onError: (e: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  async function add(files: FileList | null) {
    if (!files?.length) return;
    onError(null);
    setBusy(true);
    const next = [...value];
    for (const f of Array.from(files).slice(0, MAX_PHOTOS - value.length)) {
      try {
        const path = await uploadEvidence(f);
        next.push({ path, preview: f.type.startsWith("image/") ? URL.createObjectURL(f) : null, name: f.name });
      } catch (e) {
        onError(e instanceof Error ? e.message : "Upload failed.");
      }
    }
    onChange(next);
    setBusy(false);
  }
  return (
    <div className="flex flex-wrap gap-2">
      {value.map((p, i) => (
        <span key={p.path} className="relative h-16 w-16 rounded-lg overflow-hidden border border-gray-200 dark:border-zinc-700 bg-gray-100 dark:bg-zinc-800 grid place-items-center text-[10px] text-gray-500">
          {p.preview ? <img src={p.preview} alt="" className="h-full w-full object-cover" /> : "PDF"}
          <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onChange(value.filter((_, j) => j !== i))} className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-black/60 text-white grid place-items-center"><X className="w-3 h-3" /></button>
        </span>
      ))}
      {value.length < MAX_PHOTOS && (
        <label className="h-16 w-16 rounded-lg border-2 border-dashed border-gray-300 dark:border-zinc-700 grid place-items-center text-gray-400 cursor-pointer hover:border-emerald-500">
          {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-label="Uploading" /> : <Camera className="w-5 h-5" aria-hidden="true" />}
          <span className="sr-only">Add photos</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" multiple className="sr-only" data-testid="evidence-file" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}
