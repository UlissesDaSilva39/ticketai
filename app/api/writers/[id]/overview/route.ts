import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentSheet, people, sheetHash, writers } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { listingIncome } from "@/lib/writers/licensing";
import { songMerch } from "@/lib/writers/merch";
import { roleName } from "@/lib/writers/core";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
const PART_NAME: Record<string, string> = { melody: "Melody", chords: "Chords", bass: "Bass", drums: "Drums", guitar: "Guitar", accompaniment: "Accompaniment", vocals: "Vocals", fx: "FX", full_mix: "Full mix" };

// GET /api/writers/:id/overview : everything about the song on one page. Every member sees the same numbers.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const admin = createAdminClient();
  const song = g.a.song;
  const ownerId = song.owner_id as string;
  const [{ rows: memberRows }, cur, sheetsCount, parts, demos, notes, wlRes, proposals] = await Promise.all([
    writers(id, ownerId),
    currentSheet(id),
    quiet(admin.from("writer_split_sheets").select("id, version").eq("song_id", id)),
    quiet(admin.from("compose_parts").select("id, part, title, uploader_id, version, created_at").eq("song_id", id).eq("is_current", true).eq("removed", false).order("created_at", { ascending: false }).limit(12)),
    quiet(admin.from("writer_song_demos").select("id, title, uploader_id, created_at").eq("song_id", id).order("created_at", { ascending: false }).limit(5)),
    quiet(admin.from("writer_song_notes").select("id, author_id, body, bar, part_id, created_at").eq("song_id", id).eq("kind", "note").order("created_at", { ascending: false }).limit(3)),
    admin.from("writer_song_listings").select("listing_id, lead_id").eq("song_id", id).maybeSingle(),
    quiet(admin.from("writer_split_proposals").select("id, created_by, shares, status").eq("song_id", id).eq("status", "open")),
  ]);
  const invited = memberRows.filter((m) => m.status === "invited");
  const ppl = await people([ownerId, ...memberRows.map((m) => m.user_id as string), ...(cur?.shares ?? []).map((s) => s.user_id as string), ...parts.map((p) => p.uploader_id as string).filter(Boolean), ...demos.map((d) => d.uploader_id as string).filter(Boolean), ...notes.map((n) => n.author_id as string).filter(Boolean), ...(cur?.sheet.created_by ? [cur.sheet.created_by as string] : [])]);
  const nm = (u: string | null | undefined) => (u ? ppl.get(u)?.name ?? "A writer" : "A writer");

  // Split sheet and signatures (a signature counts only if it matches exactly what's on the sheet now).
  let sheet = null;
  const waiting: { kind: string; text: string; userId?: string; pct?: number; note?: string | null; canAnswer?: boolean }[] = [];
  if (cur) {
    const hash = await sheetHash(song, cur.sheet, cur.shares);
    const shares = cur.shares.map((s) => {
      const sig = cur.sigs.find((x) => x.user_id === s.user_id && x.sheet_hash === hash);
      return { id: s.user_id as string, name: nm(s.user_id as string), role: roleName(String(s.role)), pct: Number(s.share_pct), signedAt: (sig?.signed_at as string) ?? null };
    });
    sheet = { version: cur.sheet.version as number, status: cur.sheet.status as string, updatedAt: cur.sheet.created_at as string, updatedBy: cur.sheet.created_by ? nm(cur.sheet.created_by as string) : null, previous: Math.max(0, sheetsCount.length - 1), shares, signed: shares.filter((s) => s.signedAt).length };
    const unsigned = shares.filter((s) => !s.signedAt);
    if (cur.sheet.status === "pending" && unsigned.length) waiting.push({ kind: "sign", text: `${unsigned.map((s) => s.name).join(", ")} to sign split sheet v${cur.sheet.version}` });
  }
  for (const m of invited) {
    const p = proposals.find((x) => x.id === m.proposal_id);
    const offered = p ? (p.shares as { userId: string; pct: number }[]).find((s) => s.userId === m.user_id)?.pct : undefined;
    if (m.counter_pct !== null && m.counter_pct !== undefined && p) {
      waiting.push({ kind: "counter", userId: m.user_id as string, pct: Number(m.counter_pct), note: (m.counter_note as string) ?? null, canAnswer: g.user.id === p.created_by || g.a.isOwner, text: `${nm(m.user_id as string)} suggests ${Number(m.counter_pct)}% (offered ${offered ?? "?"}%)` });
    } else waiting.push({ kind: "invite", userId: m.user_id as string, pct: offered, text: `${nm(m.user_id as string)} to accept the invite${offered ? ` (${offered}%)` : ""}` });
  }

  // Money: licence sales by the split in force at each sale, plus merch the sellers chose to share.
  const wl = wlRes.error ? null : wlRes.data;
  const people_ = sheet?.shares ?? [];
  const licence = { totalPence: 0, sales: 0 };
  const perUser = new Map<string, number>();
  if (wl) {
    for (const s of people_) {
      const inc = (await listingIncome(admin, s.id, [wl.listing_id as string])).get(wl.listing_id as string);
      if (!inc) continue;
      licence.totalPence = inc.total;
      licence.sales = inc.sales;
      perUser.set(s.id, (perUser.get(s.id) ?? 0) + inc.mine);
    }
  }
  const merch = await songMerch(admin, id);
  for (const [u, p] of merch.perUser) perUser.set(u, (perUser.get(u) ?? 0) + p);
  const merchPeople = await people(merch.items.map((i) => i.sellerId));

  return NextResponse.json({
    me: { id: g.user.id, isOwner: g.a.isOwner },
    sheet,
    waiting,
    parts: parts.map((p) => ({ id: p.id, part: PART_NAME[String(p.part)] ?? String(p.part), title: p.title, by: nm(p.uploader_id as string), version: p.version, at: p.created_at })),
    demos: demos.map((d) => ({ id: d.id, title: d.title, by: nm(d.uploader_id as string), at: d.created_at })),
    comments: notes.map((n) => ({ id: n.id, by: nm(n.author_id as string), body: String(n.body ?? "").slice(0, 200), bar: n.bar ?? null, part: n.part_id ? PART_NAME[String(parts.find((p) => p.id === n.part_id)?.part ?? "")] ?? null : null, at: n.created_at })),
    money: {
      totalPence: licence.totalPence + merch.sharedPence,
      licencePence: licence.totalPence,
      merchPence: merch.sharedPence,
      perUser: [...perUser.entries()].map(([userId, pence]) => ({ id: userId, name: nm(userId), pence })).sort((a, b) => b.pence - a.pence),
    },
    merch: merch.items.map((i) => ({ ...i, seller: merchPeople.get(i.sellerId)?.name ?? "A writer", mine: i.sellerId === g.user.id })),
  });
}
