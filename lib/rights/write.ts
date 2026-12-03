// Server-only: saving rights records (create, edit, disputes).
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { cleanIsrc, cleanIswc, checkShares, TABLE, type AssetKind } from "./core";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Validates the form fields for a work or a recording. */
export function checkFields(kind: AssetKind, b: Record<string, unknown>) {
  const title = str(b.title, 200);
  if (!title) return { error: "Give it a title." } as const;
  if (kind === "work") {
    const iswc = cleanIswc(b.iswc);
    if (iswc === false) return { error: "That ISWC doesn't look right. It's like T-123.456.789-0." } as const;
    return { row: { title, iswc, alt_titles: str(b.alt_titles, 300) || null, notes: str(b.notes, 2000) || null } } as const;
  }
  const isrc = cleanIsrc(b.isrc);
  if (isrc === false) return { error: "That ISRC doesn't look right. It's like GB-ABC-26-00001." } as const;
  const date = str(b.release_date, 10);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Release date should be a date." } as const;
  const work = str(b.work_id, 36);
  return { row: { title, isrc, artist_name: str(b.artist_name, 200) || null, label: str(b.label, 200) || null, release_date: date || null, work_id: /^[0-9a-f-]{36}$/i.test(work) ? work : null, notes: str(b.notes, 2000) || null } } as const;
}

/** Saves the splits (replacing a draft's splits), linking @usernames to GRID members. */
export async function saveShares(kind: AssetKind, assetId: string, raw: unknown, actor: string) {
  const r = checkShares(kind, raw);
  if ("error" in r) return r;
  const admin = createAdminClient();
  const names = [...new Set(r.shares.map((s) => s.username).filter(Boolean) as string[])];
  const { data: people } = names.length ? await admin.from("profiles").select("id, username").in("username", names) : { data: [] };
  const byName = new Map((people ?? []).map((p) => [String(p.username).toLowerCase(), p.id as string]));
  const unknown = names.filter((n) => !byName.has(n.toLowerCase()));
  if (unknown.length) return { error: `No GRID member called @${unknown[0]}. Leave the username empty if they're not on GRID.` };
  await admin.from("rights_shares").update({ last_actor: actor }).eq("asset_type", kind).eq("asset_id", assetId);
  await admin.from("rights_shares").delete().eq("asset_type", kind).eq("asset_id", assetId);
  const { error } = await admin.from("rights_shares").insert(r.shares.map((s) => ({
    asset_type: kind, asset_id: assetId, party_name: s.party_name, member_id: s.username ? byName.get(s.username.toLowerCase()) : null,
    role: s.role, share_pct: s.share_pct, pro: s.pro, ipi: s.ipi, last_actor: actor,
  })));
  return error ? { error: "Couldn't save the splits." } : { ok: true as const };
}

/** If someone else has registered the same ISWC/ISRC, both records are marked disputed and kept apart. */
export async function flagConflicts(kind: AssetKind, assetId: string, ownerId: string, code: string | null) {
  if (!code) return false;
  const admin = createAdminClient();
  const col = kind === "work" ? "iswc" : "isrc";
  const { data: others } = await admin.from(TABLE[kind]).select("id, owner_id, title").eq(col, code).neq("owner_id", ownerId).neq("status", "rejected").limit(5);
  if (!others?.length) return false;
  await admin.from(TABLE[kind]).update({ disputed: true, conflict_with: others[0].id, last_actor: ownerId }).eq("id", assetId);
  for (const o of others) {
    await admin.from(TABLE[kind]).update({ disputed: true, conflict_with: assetId, last_actor: ownerId }).eq("id", o.id);
    await notifyServer({ userId: o.owner_id, type: "messages", title: "Someone registered the same " + col.toUpperCase(), body: `“${o.title}” is now marked as disputed. GRID will review both claims.`, href: `/rights/${kind}/${o.id}` }).catch(() => undefined);
  }
  return true;
}
