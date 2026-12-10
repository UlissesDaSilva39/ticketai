// Server-only: GRID Compose Room parts library and "Parts wanted".
// Every function does its own checks; routes only parse input and call these.
import { randomUUID } from "crypto";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { getEntitlements } from "@/lib/entitlements/server";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { DEMO_BUCKET, access, activity, canWork, people, type Person } from "@/lib/writers/server";
import { partLabel, type PartType } from "./core";
import { composerEarn, feeFor, feeRateFor, gbp, pctLabel, type OfferInput, type RequestInput, type libraryFilters } from "./library-core";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
const nowIso = () => new Date().toISOString();
const ext = (path: string) => (path.match(/\.(mp3|wav|m4a|aac|ogg|flac)$/i)?.[1] ?? "mp3").toLowerCase();
export class LibraryError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

async function tierRate(userId: string) {
  const e = await getEntitlements(userId).catch(() => null);
  return feeRateFor(e?.tier);
}
async function isCompose(songId: string) {
  const { data } = await createAdminClient().from("compose_tracks").select("song_id").eq("song_id", songId).maybeSingle();
  return !!data;
}

/** Put the composer on the track: as an active co-composer, with the promised split share. */
async function joinTrack(songId: string, composerId: string, pct: number, source: "library" | "wanted", sourceId: string) {
  const admin = createAdminClient();
  const { data: song } = await admin.from("writer_songs").select("owner_id").eq("id", songId).maybeSingle();
  if (song && song.owner_id !== composerId) {
    const { data: m } = await admin.from("writer_song_members").select("status").eq("song_id", songId).eq("user_id", composerId).maybeSingle();
    if (!m) await admin.from("writer_song_members").insert({ song_id: songId, user_id: composerId, role: "composer", status: "active", invited_by: song.owner_id });
    else if (m.status !== "active") await admin.from("writer_song_members").update({ status: "active" }).eq("song_id", songId).eq("user_id", composerId);
  }
  await admin.from("compose_split_promises").upsert({ song_id: songId, user_id: composerId, pct, source, source_id: sourceId }, { onConflict: "source,source_id", ignoreDuplicates: true });
}

/** Copy an audio file into a track as a new part credited to the composer. */
async function addPartFromFile(songId: string, composerId: string, fromPath: string, part: string, title: string): Promise<string | null> {
  const admin = createAdminClient();
  const to = `${songId}/${composerId}/${randomUUID()}.${ext(fromPath)}`;
  const { error: cErr } = await admin.storage.from(DEMO_BUCKET).copy(fromPath, to);
  if (cErr) { console.error("[compose-library] copy", cErr.message); return null; }
  const { data } = await admin.from("compose_parts").insert({ song_id: songId, uploader_id: composerId, part, title: title.slice(0, 120), file_path: to, version: 1, is_current: true, removed: false }).select("id").single();
  await admin.from("writer_songs").update({ updated_at: nowIso() }).eq("id", songId);
  return (data?.id as string) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Library

export type LibraryCard = {
  id: string; title: string; part: string; genre: string | null; bpm: number | null; key: string | null;
  pricePence: number; exclusivePence: number | null; splitPct: number; uses: number; owner: Person | null; mine: boolean; pro: boolean;
};

const LIB_COLS = "id, part_id, song_id, owner_id, title, part, genre, bpm, song_key, price_pence, exclusive_pence, split_pct, status, uses, created_at";

async function toCards(rows: Row[], viewerId: string | null): Promise<LibraryCard[]> {
  const ownerIds = [...new Set(rows.map((r) => r.owner_id as string))];
  const [ppl, tiers] = await Promise.all([people(ownerIds), Promise.all(ownerIds.map(async (id) => [id, (await getEntitlements(id).catch(() => null))?.tier ?? "free"] as const))]);
  const tierOf = new Map(tiers);
  return rows.map((r) => ({
    id: r.id as string, title: r.title as string, part: r.part as string, genre: (r.genre as string) ?? null, bpm: (r.bpm as number) ?? null, key: (r.song_key as string) ?? null,
    pricePence: Number(r.price_pence), exclusivePence: r.exclusive_pence === null || r.exclusive_pence === undefined ? null : Number(r.exclusive_pence),
    splitPct: Number(r.split_pct), uses: Number(r.uses) || 0, owner: ppl.get(r.owner_id as string) ?? null, mine: r.owner_id === viewerId,
    pro: tierOf.get(r.owner_id as string) !== "free",
  }));
}

export async function listLibrary(f: ReturnType<typeof libraryFilters>, viewerId: string | null) {
  const admin = createAdminClient();
  let q = admin.from("compose_library").select(LIB_COLS).eq("status", "open");
  if (f.part) q = q.eq("part", f.part);
  if (f.genre) q = q.ilike("genre", `%${f.genre}%`);
  if (f.q) q = q.ilike("title", `%${f.q}%`);
  if (f.bpmMin) q = q.gte("bpm", f.bpmMin);
  if (f.bpmMax) q = q.lte("bpm", f.bpmMax);
  q = f.sort === "new" ? q.order("created_at", { ascending: false }) : f.sort === "price" ? q.order("price_pence", { ascending: true }) : q.order("uses", { ascending: false }).order("created_at", { ascending: false });
  const { data, error } = await q.limit(60);
  if (error) return { ready: false, cards: [] as LibraryCard[] };
  const hidden = viewerId ? await hiddenUserIds(viewerId) : [];
  return { ready: true, cards: await toCards((data ?? []).filter((r) => !hidden.includes(r.owner_id as string)), viewerId) };
}

export async function loadListing(id: string) {
  const { data, error } = await createAdminClient().from("compose_library").select(LIB_COLS).eq("id", id).maybeSingle();
  return error ? null : (data as Row | null);
}

/** A short private listening link for a library part. */
export async function previewUrl(listingId: string, viewerId: string): Promise<string | null> {
  const l = await loadListing(listingId);
  if (!l || (l.status !== "open" && l.owner_id !== viewerId)) return null;
  if ((await hiddenUserIds(viewerId)).includes(l.owner_id as string)) return null;
  const admin = createAdminClient();
  const { data: p } = await admin.from("compose_parts").select("file_path").eq("id", l.part_id).maybeSingle();
  if (!p) return null;
  const { data } = await admin.storage.from(DEMO_BUCKET).createSignedUrl(p.file_path as string, 10 * 60);
  return data?.signedUrl ?? null;
}

/** Offer (or update) one of your own parts in the library. */
export async function offerPart(userId: string, songId: string, partId: string, o: OfferInput) {
  const a = await access(songId, userId);
  if (!canWork(a) || !(await isCompose(songId))) throw new LibraryError("Not found", 404);
  const admin = createAdminClient();
  const { data: part } = await admin.from("compose_parts").select("id, part, title, uploader_id, is_current, removed").eq("id", partId).eq("song_id", songId).maybeSingle();
  if (!part || !part.is_current || part.removed) throw new LibraryError("That part isn't in the track any more.", 404);
  if (part.uploader_id !== userId) throw new LibraryError("You can only offer parts you made yourself.", 403);
  if (part.part === "full_mix") throw new LibraryError("Offer single parts (melody, chords, bass…), not the full mix.");
  const { data: prev } = await admin.from("compose_library").select("id, status").eq("part_id", partId).maybeSingle();
  if (prev?.status === "sold_exclusive") throw new LibraryError("This part was sold exclusively, so it can't be offered again.", 409);
  const song = a!.song;
  const row = {
    part_id: partId, song_id: songId, owner_id: userId, title: part.title, part: part.part,
    genre: (song.genre as string) || null, bpm: Number(song.bpm) || null, song_key: (song.song_key as string) || null,
    price_pence: o.pricePence, exclusive_pence: o.exclusivePence, split_pct: o.splitPct, status: "open", updated_at: nowIso(),
  };
  const { data, error } = prev
    ? await admin.from("compose_library").update(row).eq("id", prev.id).select("id").single()
    : await admin.from("compose_library").insert(row).select("id").single();
  if (error || !data) throw new LibraryError("Couldn't save your offer.", 500);
  if (!prev) await activity(songId, userId, `offered ${partLabel(part.part as string).toLowerCase()} “${part.title}” in the parts library`);
  return { id: data.id as string };
}

export async function closeOffer(userId: string, listingId: string) {
  const { data } = await createAdminClient().from("compose_library").update({ status: "closed", updated_at: nowIso() }).eq("id", listingId).eq("owner_id", userId).eq("status", "open").select("id");
  if (!data?.length) throw new LibraryError("Not found", 404);
}

/** Your offers for a track's parts (for the Parts tab), keyed by part id. */
export async function offersForTrack(songId: string, userId: string) {
  return (await quiet(createAdminClient().from("compose_library").select("id, part_id, price_pence, exclusive_pence, split_pct, status, uses").eq("song_id", songId).eq("owner_id", userId)))
    .map((r) => ({ id: r.id as string, partId: r.part_id as string, pricePence: Number(r.price_pence), exclusivePence: r.exclusive_pence === null ? null : Number(r.exclusive_pence), splitPct: Number(r.split_pct), status: r.status as string, uses: Number(r.uses) || 0 }));
}

/** Compose tracks this member can add a part to. */
export async function myTracks(userId: string) {
  const admin = createAdminClient();
  const [owned, member] = await Promise.all([
    quiet(admin.from("writer_songs").select("id, title, genre, bpm").eq("owner_id", userId).limit(100)),
    quiet(admin.from("writer_song_members").select("song_id").eq("user_id", userId).eq("status", "active").limit(100)),
  ]);
  const extra = member.length ? await quiet(admin.from("writer_songs").select("id, title, genre, bpm").in("id", member.map((m) => m.song_id as string))) : [];
  const all = [...owned, ...extra];
  const ids = new Set((await quiet(admin.from("compose_tracks").select("song_id").in("song_id", all.length ? all.map((s) => s.id as string) : ["00000000-0000-0000-0000-000000000000"]))).map((r) => r.song_id as string));
  return all.filter((s) => ids.has(s.id as string)).map((s) => ({ id: s.id as string, title: s.title as string, genre: (s.genre as string) ?? null, bpm: (s.bpm as number) ?? null }));
}

/** Start paying for a part: returns the Stripe checkout link. */
export async function startUse(u: { id: string; email?: string | null }, listingId: string, kind: "standard" | "exclusive", targetSongId: string, origin: string) {
  const l = await loadListing(listingId);
  if (!l || l.status !== "open") throw new LibraryError("This part isn't available any more.", 404);
  if (l.owner_id === u.id) throw new LibraryError("This is your own part.");
  if ((await hiddenUserIds(u.id)).includes(l.owner_id as string)) throw new LibraryError("This part isn't available any more.", 404);
  const amount = kind === "exclusive" ? Number(l.exclusive_pence) || 0 : Number(l.price_pence);
  if (!(amount > 0)) throw new LibraryError("This part isn't offered exclusively.");
  const a = await access(targetSongId, u.id);
  if (!canWork(a) || !(await isCompose(targetSongId))) throw new LibraryError("Choose one of your Compose Room tracks.");
  if (targetSongId === l.song_id) throw new LibraryError("This part is already in that track.");
  const admin = createAdminClient();
  const { data: dup } = await admin.from("compose_part_uses").select("id").eq("listing_id", listingId).eq("target_song_id", targetSongId).eq("status", "paid").limit(1);
  if (dup?.length) throw new LibraryError("You've already added this part to that track.", 409);
  const rate = await tierRate(l.owner_id as string);
  const fee = feeFor(amount, rate);
  const { data: use, error } = await admin.from("compose_part_uses").insert({
    listing_id: listingId, buyer_id: u.id, composer_id: l.owner_id, target_song_id: targetSongId, kind, amount_pence: amount,
    fee_pence: fee, composer_earn_pence: amount - fee, split_pct: l.split_pct, status: "pending",
  }).select("id").single();
  if (error || !use) throw new LibraryError("Couldn't start. Please try again.", 500);
  const ppl = await people([l.owner_id as string]);
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment", client_reference_id: u.id, customer_email: u.email ?? undefined,
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: amount, product_data: { name: `${kind === "exclusive" ? "Exclusive use" : "Use"} of “${l.title}” (${partLabel(l.part as string)}) by ${ppl.get(l.owner_id as string)?.name ?? "a GRID composer"}` } } }],
      metadata: { type: "compose_part_use", use_id: use.id, user_id: u.id },
      payment_intent_data: { metadata: { type: "compose_part_use", use_id: use.id } },
      success_url: `${origin}/compose/${targetSongId}?part_session={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/compose/library?cancelled=1`,
    });
    await admin.from("compose_part_uses").update({ stripe_session_id: session.id }).eq("id", use.id);
    return session.url;
  } catch (e) {
    await admin.from("compose_part_uses").update({ status: "cancelled" }).eq("id", use.id);
    console.error("[compose-library] stripe", e instanceof Error ? e.message : e);
    throw new LibraryError("Payments aren't available right now. Please try again.", 502);
  }
}

/** After payment: the part goes into the buyer's track and the composer joins it. Safe to call twice. */
export async function fulfilUse(session: Stripe.Checkout.Session): Promise<{ paid: boolean; songId: string | null }> {
  const useId = session.metadata?.use_id;
  if (session.metadata?.type !== "compose_part_use" || !useId) return { paid: false, songId: null };
  const admin = createAdminClient();
  if (session.payment_status !== "paid") return { paid: false, songId: null };
  const { data: use } = await admin.from("compose_part_uses")
    .update({ status: "paid", paid_at: nowIso(), stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null })
    .eq("id", useId).eq("stripe_session_id", session.id).eq("status", "pending")
    .select("id, listing_id, buyer_id, composer_id, target_song_id, kind, amount_pence, composer_earn_pence, split_pct").maybeSingle();
  if (!use) {
    const { data: ex } = await admin.from("compose_part_uses").select("status, target_song_id").eq("id", useId).maybeSingle();
    return { paid: ex?.status === "paid", songId: (ex?.target_song_id as string) ?? null };
  }
  const l = await loadListing(use.listing_id as string);
  const songId = use.target_song_id as string;
  if (l) {
    const { data: src } = await admin.from("compose_parts").select("file_path").eq("id", l.part_id).maybeSingle();
    const newPart = src ? await addPartFromFile(songId, use.composer_id as string, src.file_path as string, l.part as string, l.title as string) : null;
    if (newPart) await admin.from("compose_part_uses").update({ new_part_id: newPart }).eq("id", use.id);
    await joinTrack(songId, use.composer_id as string, Number(use.split_pct), "library", use.id as string);
    await admin.from("compose_library").update({ uses: (Number(l.uses) || 0) + 1, ...(use.kind === "exclusive" ? { status: "sold_exclusive" } : {}), updated_at: nowIso() }).eq("id", l.id);
    const ppl = await people([use.buyer_id as string, use.composer_id as string]);
    const buyer = ppl.get(use.buyer_id as string)?.name ?? "A producer", composer = ppl.get(use.composer_id as string)?.name ?? "The composer";
    await activity(songId, use.buyer_id as string, `added ${partLabel(l.part as string).toLowerCase()} “${l.title}” by ${composer} from the parts library (${pctLabel(Number(use.split_pct))} split)`);
    await notifyServer({ userId: use.composer_id as string, type: "writers", title: `${buyer} used your ${partLabel(l.part as string).toLowerCase()} “${l.title}”`, body: `You earned ${gbp(Number(use.composer_earn_pence))}, and you've joined their track with a ${pctLabel(Number(use.split_pct))} split share.`, href: `/compose/${songId}` }).catch(() => undefined);
    await notifyServer({ userId: use.buyer_id as string, type: "writers", title: `“${l.title}” is in your track`, body: `${composer} has joined with ${pctLabel(Number(use.split_pct))}. Add them to your split sheet before you license the track.`, href: `/compose/${songId}?tab=splits` }).catch(() => undefined);
  }
  return { paid: true, songId };
}

// ---------------------------------------------------------------------------------------------
// Parts wanted

export type WantedCard = {
  id: string; title: string; details: string | null; part: string; feePence: number; splitPct: number; status: string; createdAt: string;
  requester: Person | null; mine: boolean; takes: number; myTake: boolean; song: { id: string; title: string; genre: string | null; bpm: number | null; key: string | null } | null;
};

export async function listWanted(viewerId: string, opts: { mine?: boolean } = {}) {
  const admin = createAdminClient();
  let q = admin.from("compose_requests").select("id, requester_id, song_id, part, title, details, fee_pence, split_pct, status, created_at, composer_id").order("created_at", { ascending: false }).limit(60);
  q = opts.mine ? q.eq("requester_id", viewerId).in("status", ["open", "awarded", "pending"]) : q.eq("status", "open");
  const { data, error } = await q;
  if (error) return { ready: false, cards: [] as WantedCard[] };
  const hidden = await hiddenUserIds(viewerId);
  const rows = (data ?? []).filter((r) => !hidden.includes(r.requester_id as string) && (opts.mine || r.status === "open"));
  const ids = rows.map((r) => r.id as string);
  const [takes, songs, ppl] = await Promise.all([
    ids.length ? quiet(admin.from("compose_request_takes").select("request_id, composer_id").in("request_id", ids)) : Promise.resolve([] as Row[]),
    rows.length ? quiet(admin.from("writer_songs").select("id, title, genre, bpm, song_key").in("id", rows.map((r) => r.song_id as string))) : Promise.resolve([] as Row[]),
    people(rows.map((r) => r.requester_id as string)),
  ]);
  return {
    ready: true,
    cards: rows.map((r) => {
      const s = songs.find((x) => x.id === r.song_id);
      const t = takes.filter((x) => x.request_id === r.id);
      return {
        id: r.id as string, title: r.title as string, details: (r.details as string) ?? null, part: r.part as string, feePence: Number(r.fee_pence), splitPct: Number(r.split_pct),
        status: r.status as string, createdAt: r.created_at as string, requester: ppl.get(r.requester_id as string) ?? null, mine: r.requester_id === viewerId,
        takes: t.length, myTake: t.some((x) => x.composer_id === viewerId),
        song: s ? { id: s.id as string, title: s.title as string, genre: (s.genre as string) ?? null, bpm: (s.bpm as number) ?? null, key: (s.song_key as string) ?? null } : null,
      };
    }),
  };
}

export async function loadRequest(id: string) {
  const { data, error } = await createAdminClient().from("compose_requests").select("*").eq("id", id).maybeSingle();
  return error ? null : (data as Row | null);
}

/** Post a request: the fee is paid now and held by GRID. Returns the Stripe link. */
export async function startRequest(u: { id: string; email?: string | null }, songId: string, r: RequestInput, origin: string) {
  const a = await access(songId, u.id);
  if (!canWork(a) || !(await isCompose(songId))) throw new LibraryError("Choose one of your Compose Room tracks.");
  const admin = createAdminClient();
  const { data: row, error } = await admin.from("compose_requests").insert({
    requester_id: u.id, song_id: songId, part: r.part, title: r.title, details: r.details, fee_pence: r.feePence, split_pct: r.splitPct, status: "pending",
  }).select("id").single();
  if (error || !row) throw new LibraryError("Couldn't post the request.", 500);
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment", client_reference_id: u.id, customer_email: u.email ?? undefined,
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: r.feePence, product_data: { name: `Parts wanted: ${r.title} (held by GRID until you pick a take)` } } }],
      metadata: { type: "compose_request", request_id: row.id, user_id: u.id },
      payment_intent_data: { metadata: { type: "compose_request", request_id: row.id } },
      success_url: `${origin}/compose/wanted?posted={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/compose/wanted?cancelled=1`,
    });
    await admin.from("compose_requests").update({ stripe_session_id: session.id }).eq("id", row.id);
    return session.url;
  } catch (e) {
    await admin.from("compose_requests").update({ status: "cancelled", cancelled_at: nowIso() }).eq("id", row.id);
    console.error("[compose-wanted] stripe", e instanceof Error ? e.message : e);
    throw new LibraryError("Payments aren't available right now. Please try again.", 502);
  }
}

export async function fulfilRequest(session: Stripe.Checkout.Session) {
  const id = session.metadata?.request_id;
  if (session.metadata?.type !== "compose_request" || !id || session.payment_status !== "paid") return false;
  const { data } = await createAdminClient().from("compose_requests")
    .update({ status: "open", paid_at: nowIso(), stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null })
    .eq("id", id).eq("stripe_session_id", session.id).eq("status", "pending").select("id");
  return !!data?.length;
}

/** A take can only be uploaded to this path (private store). */
export const takePathFor = (requestId: string, userId: string, extension: string) => `wanted/${requestId}/${userId}/${randomUUID()}.${extension}`;
export const isTakePath = (path: string, requestId: string, userId: string) => new RegExp(`^wanted/${requestId}/${userId}/[0-9a-f-]{36}\\.(mp3|wav|m4a|aac|ogg|flac)$`).test(path);

async function openRequestFor(userId: string, requestId: string) {
  const r = await loadRequest(requestId);
  if (!r || r.status !== "open") throw new LibraryError("This request isn't open any more.", 404);
  if (r.requester_id === userId) throw new LibraryError("This is your own request.");
  if ((await hiddenUserIds(userId)).includes(r.requester_id as string)) throw new LibraryError("This request isn't open any more.", 404);
  return r;
}

export async function takeUploadUrl(userId: string, requestId: string, extension: string) {
  await openRequestFor(userId, requestId);
  const path = takePathFor(requestId, userId, extension);
  const { data, error } = await createAdminClient().storage.from(DEMO_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new LibraryError("Uploads are being set up. Try again soon.", 503);
  return { bucket: DEMO_BUCKET, path, token: data.token };
}

export async function sendTake(userId: string, requestId: string, path: string, note: string | null) {
  const r = await openRequestFor(userId, requestId);
  if (!isTakePath(path, requestId, userId)) throw new LibraryError("Upload your take first.");
  const admin = createAdminClient();
  const { error } = await admin.from("compose_request_takes").upsert({ request_id: requestId, composer_id: userId, file_path: path, note, status: "sent", created_at: nowIso() }, { onConflict: "request_id,composer_id" });
  if (error) throw new LibraryError("Couldn't send your take.", 500);
  const ppl = await people([userId]);
  await notifyServer({ userId: r.requester_id as string, type: "writers", title: `New take for “${r.title}”`, body: `${ppl.get(userId)?.name ?? "A composer"} sent a ${partLabel(r.part as string).toLowerCase()}. Listen and pick one.`, href: `/compose/wanted?mine=1` }).catch(() => undefined);
}

/** The requester's view: takes with private listening links. */
export async function takesFor(userId: string, requestId: string) {
  const r = await loadRequest(requestId);
  if (!r || r.requester_id !== userId) throw new LibraryError("Not found", 404);
  const admin = createAdminClient();
  const takes = await quiet(admin.from("compose_request_takes").select("id, composer_id, file_path, note, status, created_at").eq("request_id", requestId).order("created_at"));
  const [signed, ppl] = await Promise.all([
    takes.length ? admin.storage.from(DEMO_BUCKET).createSignedUrls(takes.map((t) => t.file_path as string), 30 * 60) : Promise.resolve({ data: [] as { signedUrl: string | null }[] }),
    people(takes.map((t) => t.composer_id as string)),
  ]);
  return takes.map((t, i) => ({ id: t.id as string, composer: ppl.get(t.composer_id as string) ?? null, note: (t.note as string) ?? null, status: t.status as string, at: t.created_at as string, url: signed.data?.[i]?.signedUrl ?? null }));
}

/** A short listening link to the requester's track, so composers can play along. */
export async function referenceUrl(viewerId: string, requestId: string) {
  const r = await loadRequest(requestId);
  if (!r || (r.status !== "open" && r.requester_id !== viewerId)) return null;
  if ((await hiddenUserIds(viewerId)).includes(r.requester_id as string)) return null;
  const admin = createAdminClient();
  const parts = await quiet(admin.from("compose_parts").select("part, file_path, created_at").eq("song_id", r.song_id).eq("is_current", true).eq("removed", false).order("created_at", { ascending: false }).limit(20));
  const ref = parts.find((p) => p.part === "full_mix") ?? parts[0];
  if (!ref) return null;
  const { data } = await admin.storage.from(DEMO_BUCKET).createSignedUrl(ref.file_path as string, 10 * 60);
  return data?.signedUrl ?? null;
}

/** Pick a take: the composer is paid (fee minus GRID's share), joins the track and the take goes in as a part. */
export async function pickTake(userId: string, requestId: string, takeId: string) {
  const r = await loadRequest(requestId);
  if (!r || r.requester_id !== userId) throw new LibraryError("Not found", 404);
  if (r.status !== "open") throw new LibraryError("A take has already been picked, or the request is closed.", 409);
  const admin = createAdminClient();
  const { data: take } = await admin.from("compose_request_takes").select("id, composer_id, file_path").eq("id", takeId).eq("request_id", requestId).maybeSingle();
  if (!take) throw new LibraryError("That take isn't here any more.", 404);
  const rate = await tierRate(take.composer_id as string);
  const earn = composerEarn(Number(r.fee_pence), rate);
  const { data: won } = await admin.from("compose_requests")
    .update({ status: "awarded", awarded_at: nowIso(), composer_id: take.composer_id, composer_earn_pence: earn, fee_rate: rate, picked_take_id: take.id })
    .eq("id", requestId).eq("status", "open").select("id");
  if (!won?.length) throw new LibraryError("A take has already been picked.", 409);
  await admin.from("compose_request_takes").update({ status: "picked" }).eq("id", take.id);
  await admin.from("compose_request_takes").update({ status: "passed" }).eq("request_id", requestId).neq("id", take.id);
  const songId = r.song_id as string;
  await addPartFromFile(songId, take.composer_id as string, take.file_path as string, r.part as string, r.title as string);
  await joinTrack(songId, take.composer_id as string, Number(r.split_pct), "wanted", requestId);
  const ppl = await people([userId, take.composer_id as string]);
  await activity(songId, userId, `picked ${ppl.get(take.composer_id as string)?.name ?? "a composer"}'s take for “${r.title}” (${pctLabel(Number(r.split_pct))} split)`);
  await notifyServer({ userId: take.composer_id as string, type: "writers", title: `Your take was picked: “${r.title}”`, body: `You earned ${gbp(earn)} and joined ${ppl.get(userId)?.name ?? "their"} track with a ${pctLabel(Number(r.split_pct))} split share.`, href: `/compose/${songId}` }).catch(() => undefined);
  return { songId, earnPence: earn };
}

/** Cancel before a take is picked: unpaid requests just close; paid ones are refunded in full. */
export async function cancelRequest(userId: string, requestId: string) {
  const r = await loadRequest(requestId);
  if (!r || r.requester_id !== userId) throw new LibraryError("Not found", 404);
  const admin = createAdminClient();
  if (r.status === "pending") {
    await admin.from("compose_requests").update({ status: "cancelled", cancelled_at: nowIso() }).eq("id", requestId).eq("status", "pending");
    return;
  }
  if (r.status !== "open") throw new LibraryError("A take has already been picked, so this can't be cancelled.", 409);
  if (!r.stripe_payment_intent) throw new LibraryError("Couldn't find the payment to refund. Contact support.", 409);
  try {
    await stripe.refunds.create({ payment_intent: r.stripe_payment_intent as string, metadata: { type: "compose_request", request_id: requestId } });
  } catch (e) {
    console.error("[compose-wanted] refund", e instanceof Error ? e.message : e);
    throw new LibraryError("Refunds aren't available right now. Please try again.", 502);
  }
  await admin.from("compose_requests").update({ status: "cancelled", cancelled_at: nowIso() }).eq("id", requestId).eq("status", "open");
  const takers = await quiet(admin.from("compose_request_takes").select("composer_id").eq("request_id", requestId));
  for (const t of takers) await notifyServer({ userId: t.composer_id as string, type: "writers", title: `“${r.title}” was cancelled`, body: "The producer closed this request without picking a take.", href: "/compose/wanted" }).catch(() => undefined);
}

// ---------------------------------------------------------------------------------------------
// Earnings, split promises and Stripe events

export async function libraryEarnings(userId: string) {
  const admin = createAdminClient();
  const [uses, awards, offers] = await Promise.all([
    quiet(admin.from("compose_part_uses").select("composer_earn_pence").eq("composer_id", userId).eq("status", "paid")),
    quiet(admin.from("compose_requests").select("composer_earn_pence").eq("composer_id", userId).eq("status", "awarded")),
    quiet(admin.from("compose_library").select("id").eq("owner_id", userId).eq("status", "open")),
  ]);
  return {
    uses: uses.length, usesPence: uses.reduce((t, u) => t + (Number(u.composer_earn_pence) || 0), 0),
    takes: awards.length, takesPence: awards.reduce((t, u) => t + (Number(u.composer_earn_pence) || 0), 0), offers: offers.length,
  };
}

export async function promisesFor(songId: string) {
  return (await quiet(createAdminClient().from("compose_split_promises").select("user_id, pct, source").eq("song_id", songId)))
    .map((p) => ({ userId: p.user_id as string, pct: Number(p.pct), source: p.source as string }));
}

export async function handleComposeEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded" && event.type !== "checkout.session.expired") return false;
  const session = event.data.object as Stripe.Checkout.Session;
  const type = session.metadata?.type;
  if (type !== "compose_part_use" && type !== "compose_request") return false;
  const admin = createAdminClient();
  if (event.type === "checkout.session.expired") {
    if (type === "compose_part_use" && session.metadata?.use_id) await admin.from("compose_part_uses").update({ status: "cancelled" }).eq("id", session.metadata.use_id).eq("status", "pending");
    if (type === "compose_request" && session.metadata?.request_id) await admin.from("compose_requests").update({ status: "cancelled", cancelled_at: nowIso() }).eq("id", session.metadata.request_id).eq("status", "pending");
    return true;
  }
  if (type === "compose_part_use") await fulfilUse(session);
  else await fulfilRequest(session);
  return true;
}

export type { PartType };
