// Server-only: turn an approved remix into an Official Remix on GRID Licensing,
// with its artist / remixer split. Used by single approvals and contest results.
import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LICENCE_BUCKET } from "@/lib/licensing/server";
import { people } from "@/lib/writers/server";
import { REMIX_BUCKET } from "./terms";

type Row = Record<string, unknown>;
export type LicencePrices = { creator: number | null; commercial: number | null; sync: number | null };
export const DEFAULT_PRICES: LicencePrices = { creator: 2900, commercial: 9900, sync: null };

/**
 * Copies the remix file into the licensing store and lists it (owned by the artist).
 * The caller has already claimed the submission as approved. Never leaves a remix on
 * sale without its split: if any step fails the listing is paused and an error returned.
 */
export async function makeOfficial(admin: SupabaseClient, sub: Row, track: Row, prices: LicencePrices = DEFAULT_PRICES): Promise<{ listingId: string } | { error: string }> {
  const artistId = track.owner_id as string;
  const dl = await admin.storage.from(REMIX_BUCKET).download(sub.file_path as string);
  if (dl.error || !dl.data) return { error: "Couldn't read the remix file. Try again." };
  const ext = String(sub.file_path).split(".").pop() ?? "mp3";
  const path = `${artistId}/remix/${track.id}/${randomUUID()}.${ext}`;
  const up = await admin.storage.from(LICENCE_BUCKET).upload(path, dl.data, { contentType: dl.data.type || "audio/mpeg", upsert: false });
  if (up.error) return { error: "Couldn't prepare the remix for licensing. Try again." };

  const ppl = await people([artistId, sub.remixer_id as string]);
  const artist = ppl.get(artistId)?.name ?? (track.artist_name as string);
  const remixer = ppl.get(sub.remixer_id as string)?.name ?? "Remixer";
  const now = new Date().toISOString();
  const { data: listing, error } = await admin.from("licence_listings").insert({
    owner_id: artistId, track_title: String(sub.title).slice(0, 120), artist_name: `${track.artist_name} × ${remixer}`.slice(0, 120),
    composer: `${artist} (original), ${remixer} (remix)`.slice(0, 200), genre: (sub.genre as string) ?? (track.genre as string) ?? null,
    description: `Official remix of "${track.title}", approved by ${track.artist_name} on GRID Remix.`.slice(0, 1000), cover_url: (track.cover_url as string) ?? null,
    price_creator: prices.creator, price_commercial: prices.commercial, price_sync: prices.sync,
    rights_confirmed_at: now, status: "active", deals_count: 0, created_at: now, updated_at: now,
  }).select("id").single();
  if (error || !listing) return { error: "Couldn't list the remix. Try again." };
  const steps = await Promise.all([
    admin.from("licence_listing_files").insert({ listing_id: listing.id, file_path: path, file_name: `${String(sub.title).replace(/[^\w\- ()]+/g, "").slice(0, 80) || "remix"}.${ext}` }),
    admin.from("remix_listings").insert({ listing_id: listing.id, submission_id: sub.id, track_id: track.id, artist_id: artistId, remixer_id: sub.remixer_id, artist_pct: track.artist_pct, created_at: now }),
    admin.from("remix_submissions").update({ listing_id: listing.id }).eq("id", sub.id as string),
  ]);
  if (steps.some((x) => x.error)) {
    await admin.from("licence_listings").update({ status: "paused" }).eq("id", listing.id);
    return { error: "Couldn't finish approving. Try again." };
  }
  return { listingId: listing.id as string };
}
