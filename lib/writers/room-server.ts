// Server-only: split versions made from invites and imports, signatures from acceptances, and split history.
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { activity, currentSheet, people, sheetHash } from "./server";
import { diffShares, describeChange, type ShareLite } from "./room-core";
import { roleName } from "./core";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

/** Saves a new split sheet version (the previous one is kept as superseded) and asks the others to sign. */
export async function createVersion(song: Row, shares: ShareLite[], createdBy: string, changeNote: string, opts: { proposalId?: string; skipNotify?: string[] } = {}) {
  const admin = createAdminClient();
  const id = song.id as string;
  const cur = await currentSheet(id);
  const version = ((cur?.sheet.version as number) ?? 0) + 1;
  const { data: sheet, error } = await admin
    .from("writer_split_sheets")
    .insert({ song_id: id, version, status: "pending", master_note: (cur?.sheet.master_note as string) ?? null, created_by: createdBy, change_note: changeNote.slice(0, 300), proposal_id: opts.proposalId ?? null })
    .select("*")
    .single();
  if (error || !sheet) throw new Error(error?.code === "23505" ? "Someone else just changed the split sheet. Try again." : "Couldn't save the split sheet.");
  const { error: sErr } = await admin.from("writer_split_shares").insert(shares.map((s) => ({ sheet_id: sheet.id, user_id: s.userId, role: s.role, share_pct: s.pct })));
  if (sErr) {
    await admin.from("writer_split_sheets").delete().eq("id", sheet.id);
    throw new Error("Couldn't save the shares.");
  }
  if (cur) await admin.from("writer_split_sheets").update({ status: "superseded" }).eq("id", cur.sheet.id);
  if (song.stage === "splits_agreed") await admin.from("writer_songs").update({ stage: "writing", updated_at: new Date().toISOString() }).eq("id", id);
  await activity(id, createdBy, `split sheet v${version}: ${changeNote}`);
  const skip = new Set([createdBy, ...(opts.skipNotify ?? [])]);
  for (const s of shares)
    if (!skip.has(s.userId))
      await notifyServer({ userId: s.userId, type: "writers", title: `Please sign the split sheet for “${song.title}”`, body: `Version ${version}: ${changeNote}. Your share: ${s.pct}%.`, href: `/writers/${id}?tab=splits` }).catch(() => undefined);
  return { sheet, version };
}

/** Records a signature (typed name + fingerprint) and locks the sheet once everyone has signed. */
export async function signAs(song: Row, sheet: Row, userId: string, typedName: string) {
  const admin = createAdminClient();
  const { data: shares } = await admin.from("writer_split_shares").select("user_id, role, share_pct, pro, ipi").eq("sheet_id", sheet.id);
  const hash = await sheetHash(song, sheet, shares ?? []);
  await admin.from("writer_split_signatures").upsert({ sheet_id: sheet.id, user_id: userId, typed_name: typedName, sheet_hash: hash, signed_at: new Date().toISOString() });
  await activity(song.id as string, userId, `signed split sheet v${sheet.version}`);
  const { data: sigs } = await admin.from("writer_split_signatures").select("user_id, sheet_hash").eq("sheet_id", sheet.id);
  const done = (shares ?? []).every((s) => (sigs ?? []).some((x) => x.user_id === s.user_id && x.sheet_hash === hash));
  if (!done) return false;
  const now = new Date().toISOString();
  await admin.from("writer_split_sheets").update({ status: "signed", locked_at: now }).eq("id", sheet.id).eq("status", "pending");
  if (song.stage === "writing") await admin.from("writer_songs").update({ stage: "splits_agreed", updated_at: now }).eq("id", song.id);
  await activity(song.id as string, null, `Split sheet v${sheet.version} signed by everyone and locked`);
  // Same rule as signing in the Split sheet tab: a song on sale pauses until a new Co-Writing agreement is signed.
  const { data: wl } = await admin.from("writer_song_listings").select("listing_id, lead_id").eq("song_id", song.id).maybeSingle();
  if (wl) {
    await admin.from("licence_listings").update({ status: "paused" }).eq("id", wl.listing_id).eq("status", "active");
    await notifyServer({ userId: wl.lead_id as string, type: "writers", title: `“${song.title}” paused on GRID Licensing`, body: "The split changed. Sign a new Co-Writing & Split Agreement, then put it back on sale.", href: `/writers/${song.id}?tab=license` }).catch(() => undefined);
  }
  return true;
}

export type Proposal = { id: string; song_id: string; created_by: string | null; kind: "invite" | "import"; shares: ShareLite[]; base_version: number; status: string };

export async function proposalById(id: string | null | undefined): Promise<Proposal | null> {
  if (!id) return null;
  const { data } = await createAdminClient().from("writer_split_proposals").select("*").eq("id", id).maybeSingle();
  return (data as Proposal) ?? null;
}

/**
 * Applies a proposal once every invited writer in it has accepted: a new split sheet version is made
 * from it, and each acceptance is recorded as that writer's signature. If the split changed in the
 * meantime the proposal goes stale and its author is told (nothing is applied on an old basis).
 */
export async function applyIfReady(song: Row, p: Proposal): Promise<"applied" | "waiting" | "stale"> {
  const admin = createAdminClient();
  if (p.status !== "open") return p.status === "applied" ? "applied" : "stale";
  const { data: members } = await admin.from("writer_song_members").select("user_id, status, accepted_name, accepted_at").eq("song_id", song.id).eq("proposal_id", p.id);
  const invited = members ?? [];
  if (invited.some((m) => m.status !== "active" || !m.accepted_at)) return "waiting";
  const cur = await currentSheet(song.id as string);
  if (((cur?.sheet.version as number) ?? 0) !== p.base_version) {
    await admin.from("writer_split_proposals").update({ status: "stale" }).eq("id", p.id).eq("status", "open");
    if (p.created_by)
      await notifyServer({ userId: p.created_by, type: "writers", title: `The split for “${song.title}” changed before everyone accepted`, body: "Your proposed split wasn't applied. Open the split sheet to propose it again.", href: `/writers/${song.id}?tab=splits` }).catch(() => undefined);
    return "stale";
  }
  const ppl = await people(invited.map((m) => m.user_id as string));
  const note =
    p.kind === "import"
      ? "Imported from a spreadsheet"
      : invited.map((m) => `${ppl.get(m.user_id as string)?.name ?? "A writer"} joined at ${p.shares.find((s) => s.userId === m.user_id)?.pct ?? 0}%`).join(", ");
  const { sheet, version } = await createVersion(song, p.shares, p.created_by ?? (song.owner_id as string), note, { proposalId: p.id, skipNotify: invited.map((m) => m.user_id as string) });
  await admin.from("writer_split_proposals").update({ status: "applied", applied_version: version, applied_at: new Date().toISOString() }).eq("id", p.id);
  for (const m of invited) await signAs(song, sheet, m.user_id as string, String(m.accepted_name ?? ppl.get(m.user_id as string)?.name ?? "Writer"));
  return "applied";
}

/** Every version of the split sheet with what changed, who made it, and who signed it. */
export async function splitHistory(songId: string) {
  const admin = createAdminClient();
  const sheets = await quiet(admin.from("writer_split_sheets").select("*").eq("song_id", songId).order("version", { ascending: true }));
  if (!sheets.length) return [];
  const ids = sheets.map((s) => s.id as string);
  const [shares, sigs] = await Promise.all([
    quiet(admin.from("writer_split_shares").select("sheet_id, user_id, role, share_pct").in("sheet_id", ids)),
    quiet(admin.from("writer_split_signatures").select("sheet_id, user_id, typed_name, signed_at").in("sheet_id", ids)),
  ]);
  const ppl = await people([...shares.map((s) => s.user_id as string), ...sheets.map((s) => s.created_by as string).filter(Boolean)]);
  const name = (id: string) => ppl.get(id)?.name ?? "A writer";
  let prev: { userId: string; pct: number; role: string }[] | null = null;
  const out = [];
  for (const sh of sheets) {
    const mine = shares.filter((s) => s.sheet_id === sh.id).map((s) => ({ userId: s.user_id as string, pct: Number(s.share_pct), role: String(s.role) }));
    const changes = diffShares(prev, mine).map((c) => describeChange(c, name(c.userId), prev === null));
    out.push({
      version: sh.version as number,
      status: sh.status as string,
      createdAt: sh.created_at as string,
      lockedAt: (sh.locked_at as string) ?? null,
      by: sh.created_by ? name(sh.created_by as string) : null,
      note: (sh.change_note as string) ?? null,
      changes,
      shares: mine.map((s) => ({ id: s.userId, name: name(s.userId), role: roleName(s.role), pct: s.pct })),
      signatures: sigs.filter((g) => g.sheet_id === sh.id).map((g) => ({ id: g.user_id as string, name: name(g.user_id as string), typedName: g.typed_name as string, at: g.signed_at as string })),
    });
    prev = mine;
  }
  return out.reverse();
}
