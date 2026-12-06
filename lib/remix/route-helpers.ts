// Server-only: shared bits for /api/remix/* routes.
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function signedIn(): Promise<{ id: string; email: string | null } | NextResponse> {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return { id: user.id, email: user.email ?? null };
}

export const AUDIO_EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/flac": "flac", "audio/x-flac": "flac", "application/zip": "zip", "application/x-zip-compressed": "zip" };
export const intOr = (v: unknown, min: number, max: number): number | null => { if (v === null || v === undefined || v === "") return null; const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
export const text = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
