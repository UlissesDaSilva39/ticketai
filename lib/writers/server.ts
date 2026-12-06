// Server-only: GRID Writers Room data access. Every function checks membership.
import { createHash } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { displayName } from "@/lib/display";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { sheetCanonical } from "./core";

export const DEMO_BUCKET = "writer-demos";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

export type Person = { id: string; name: string; username: string | null; avatar: string | null };
export type Access = { song: Row; isOwner: boolean; status: "owner" | "active" | "invited" | null };

export async function people(ids: string[]): Promise<Map<string, Person>> {
  const out = new Map<string, Person>();
  if (!ids.length) return out;
  for (const p of await quiet(createAdminClient().from("profiles").select("id, full_name, username, avatar_url").in("id", [...new Set(ids)])))
    out.set(p.id as string, { id: p.id as string, name: displayName(p), username: (p.username as string) ?? null, avatar: (p.avatar_url as string) ?? null });
  return out;
}

/** The song and this member's place in it (null when they have no access at all). */
export async function access(songId: string, userId: string): Promise<Access | null> {
  const admin = createAdminClient();
  const { data: song, error } = await admin.from("writer_songs").select("*").eq("id", songId).maybeSingle();
  if (error || !song) return null;
  if (song.owner_id === userId) return { song, isOwner: true, status: "owner" };
  const { data: m } = await admin.from("writer_song_members").select("status").eq("song_id", songId).eq("user_id", userId).maybeSingle();
  if (!m || (m.status !== "active" && m.status !== "invited")) return null;
  return { song, isOwner: false, status: m.status as "active" | "invited" };
}
export const canWork = (a: Access | null) => !!a && (a.status === "owner" || a.status === "active");

/** Owner + active members (the people who can be on the split sheet). */
export async function writers(songId: string, ownerId: string) {
  const rows = await quiet(createAdminClient().from("writer_song_members").select("user_id, role, status, created_at").eq("song_id", songId));
  return { rows, activeIds: [ownerId, ...rows.filter((r) => r.status === "active").map((r) => r.user_id as string)] };
}

export async function activity(songId: string, authorId: string | null, body: string, kind: "note" | "activity" = "activity") {
  await createAdminClient().from("writer_song_notes").insert({ song_id: songId, author_id: authorId, kind, body: body.slice(0, 2000) });
}

/** The current split sheet (latest version that isn't superseded) with its shares and signatures. */
export async function currentSheet(songId: string) {
  const admin = createAdminClient();
  const { data: sheet } = await admin.from("writer_split_sheets").select("*").eq("song_id", songId).neq("status", "superseded").order("version", { ascending: false }).limit(1).maybeSingle();
  if (!sheet) return null;
  const [shares, sigs] = await Promise.all([
    quiet(admin.from("writer_split_shares").select("user_id, role, share_pct, pro, ipi").eq("sheet_id", sheet.id)),
    quiet(admin.from("writer_split_signatures").select("user_id, typed_name, signed_at, sheet_hash").eq("sheet_id", sheet.id)),
  ]);
  return { sheet, shares, sigs };
}

export async function sheetHash(song: Row, sheet: Row, shares: Row[]) {
  const names = await people(shares.map((s) => s.user_id as string));
  const canon = sheetCanonical({
    songId: song.id as string, title: song.title as string, version: sheet.version as number, masterNote: (sheet.master_note as string) ?? null,
    shares: shares.map((s) => ({ userId: s.user_id as string, name: names.get(s.user_id as string)?.name ?? "", role: s.role as string, pct: Number(s.share_pct), pro: (s.pro as string) ?? null, ipi: (s.ipi as string) ?? null })),
  });
  return createHash("sha256").update(canon).digest("hex");
}

export { hiddenUserIds };

import { buildArranger, buildCowrite, type ArrangerFields, type CowriteFields, type WriterLine } from "./agreements";
import { roleName } from "./core";

/** The split sheet with a given version (any status). */
export async function sheetByVersion(songId: string, version: number) {
  const admin = createAdminClient();
  const { data: sheet } = await admin.from("writer_split_sheets").select("*").eq("song_id", songId).eq("version", version).maybeSingle();
  if (!sheet) return null;
  const { data: shares } = await admin.from("writer_split_shares").select("user_id, role, share_pct, pro, ipi").eq("sheet_id", sheet.id);
  return { sheet, shares: shares ?? [] };
}

/** The agreement's text: frozen once sent; drafts are rendered from their fields. */
export async function agreementText(song: Row, agr: Row): Promise<string> {
  if (agr.body_text) return agr.body_text as string;
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  if (agr.template === "cowrite") {
    const f = agr.fields as CowriteFields;
    const s = await sheetByVersion(song.id as string, f.sheetVersion);
    const ppl = await people([...(s?.shares ?? []).map((x) => x.user_id as string), f.leadId]);
    const writersList: WriterLine[] = (s?.shares ?? []).map((x) => ({ userId: x.user_id as string, name: ppl.get(x.user_id as string)?.name ?? "Writer", role: roleName(String(x.role)), pct: Number(x.share_pct), pro: (x.pro as string) ?? null, ipi: (x.ipi as string) ?? null }));
    return buildCowrite({ title: song.title as string, writers: writersList, masterNote: (s?.sheet.master_note as string) ?? null, leadName: ppl.get(f.leadId)?.name ?? "the Lead Writer", date, version: agr.version as number, f });
  }
  const f = agr.fields as ArrangerFields;
  const { activeIds } = await writers(song.id as string, song.owner_id as string);
  const ppl = await people(activeIds);
  return buildArranger({ title: song.title as string, arrangerName: ppl.get(f.arrangerId)?.name ?? "the Arranger", commissioners: activeIds.filter((x) => x !== f.arrangerId).map((x) => ppl.get(x)?.name ?? "Writer"), date, version: agr.version as number, f });
}

export const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");
