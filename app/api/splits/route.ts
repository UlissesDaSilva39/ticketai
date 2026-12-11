import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlements } from "@/lib/entitlements/server";
import { people } from "@/lib/writers/server";
import { listingIncome } from "@/lib/writers/licensing";
import { composeIds } from "@/lib/compose/server";
import { splitsSummary, type SplitSong } from "@/lib/writers/splits-hub";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

// GET /api/splits : every song you write on (owned or joined) with its current split sheet, your share,
// who still has to sign, what you've earned from it on GRID, and your open invitations.
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const [owned, memberships, ent] = await Promise.all([
    quiet(admin.from("writer_songs").select("id, owner_id, title, stage, archived, updated_at").eq("owner_id", user.id).eq("archived", false).order("updated_at", { ascending: false }).limit(200)),
    quiet(admin.from("writer_song_members").select("song_id, status, role, invited_by, proposal_id, created_at").eq("user_id", user.id).in("status", ["active", "invited"])),
    getEntitlements(user.id),
  ]);
  const joinedIds = memberships.map((m) => m.song_id as string).filter((id) => !owned.some((o) => o.id === id));
  const joined = joinedIds.length ? await quiet(admin.from("writer_songs").select("id, owner_id, title, stage, archived, updated_at").in("id", joinedIds).eq("archived", false)) : [];
  const compose = await composeIds([...owned, ...joined].map((s) => s.id as string));
  const all = [...owned, ...joined].filter((s) => !compose.has(s.id as string));
  const ids = all.map((s) => s.id as string);
  const [members, sheets, listings] = await Promise.all([
    ids.length ? quiet(admin.from("writer_song_members").select("song_id, user_id, status").in("song_id", ids).eq("status", "active")) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("writer_split_sheets").select("id, song_id, status, version, created_at").in("song_id", ids).neq("status", "superseded")) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("writer_song_listings").select("song_id, listing_id").in("song_id", ids)) : Promise.resolve([] as Row[]),
  ]);
  const sheetIds = sheets.map((s) => s.id as string);
  const propIds = memberships.map((m) => m.proposal_id as string).filter(Boolean);
  const [shares, sigs, props, income] = await Promise.all([
    sheetIds.length ? quiet(admin.from("writer_split_shares").select("sheet_id, user_id, share_pct").in("sheet_id", sheetIds)) : Promise.resolve([] as Row[]),
    sheetIds.length ? quiet(admin.from("writer_split_signatures").select("sheet_id, user_id").in("sheet_id", sheetIds)) : Promise.resolve([] as Row[]),
    propIds.length ? quiet(admin.from("writer_split_proposals").select("id, shares, status").in("id", propIds)) : Promise.resolve([] as Row[]),
    listingIncome(admin, user.id, listings.map((l) => l.listing_id as string)).catch(() => new Map<string, { mine: number; total: number; sales: number }>()),
  ]);
  const ppl = await people([...all.map((s) => s.owner_id as string), ...members.map((m) => m.user_id as string), ...shares.map((x) => x.user_id as string), ...memberships.map((m) => m.invited_by as string).filter(Boolean)]);
  const list: SplitSong[] = all.map((s) => {
    const id = s.id as string;
    const sh = sheets.filter((x) => x.song_id === id).sort((a, b) => (b.version as number) - (a.version as number))[0];
    const need = sh ? shares.filter((x) => x.sheet_id === sh.id) : [];
    const got = sh ? sigs.filter((x) => x.sheet_id === sh.id).map((x) => x.user_id as string) : [];
    const writerIds = [...new Set([s.owner_id as string, ...members.filter((m) => m.song_id === id).map((m) => m.user_id as string)])];
    const inv = memberships.find((m) => m.song_id === id && m.status === "invited");
    const prop = inv?.proposal_id ? props.find((p) => p.id === inv.proposal_id && p.status === "open") : null;
    const offered = prop ? ((prop.shares as { userId: string; pct: number }[]) ?? []).find((x) => x.userId === user.id)?.pct ?? null : null;
    const listing = listings.find((l) => l.song_id === id);
    const mineShare = need.find((x) => x.user_id === user.id);
    return {
      id, title: s.title as string, mine: s.owner_id === user.id, updatedAt: s.updated_at as string,
      writers: writerIds.map((w) => ppl.get(w)).filter(Boolean).map((p) => ({ id: p!.id, name: p!.name, avatar: p!.avatar })),
      myPct: mineShare ? Number(mineShare.share_pct) : null,
      sheet: sh ? {
        version: sh.version as number, status: sh.status as string, createdAt: sh.created_at as string, signed: got.length, total: need.length,
        needsMe: need.some((x) => x.user_id === user.id) && !got.includes(user.id),
        unsigned: need.filter((x) => !got.includes(x.user_id as string) && x.user_id !== user.id).map((x) => ppl.get(x.user_id as string)?.name ?? "A co-writer"),
      } : null,
      listed: !!listing, earnedPence: listing ? income.get(listing.listing_id as string)?.mine ?? 0 : 0,
      invite: inv ? { by: ppl.get(inv.invited_by as string)?.name ?? "A writer", role: inv.role as string, pct: offered } : null,
    };
  });
  const limit = ent.features.writer_rooms as number;
  return NextResponse.json({
    songs: list, summary: splitsSummary(list), tier: ent.tier,
    limit: Number.isFinite(limit) ? limit : null, owned: owned.filter((s) => !compose.has(s.id as string)).length,
    canPitch: !!ent.features.writer_brief_pitch,
  }, { headers: { "cache-control": "no-store" } });
}

// POST /api/splits used to "save" splits even when nothing was stored. Split sheets are now
// made through the Writers Room (see /splits), where every writer signs.
export async function POST() {
  return NextResponse.json({ error: "Split sheets are now made on the Splits page, where every writer signs.", next: "/splits?new=1" }, { status: 410 });
}
