import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { notifyServer } from "@/lib/notify-server";
import { blockBetween, UUID } from "@/lib/privacy/blocks";
import { displayName } from "@/lib/display";
import { checkShares, isWriterRole, MAX_MEMBERS, roleName } from "@/lib/writers/core";
import { activity, currentSheet, people, writers } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { createVersion } from "@/lib/writers/room-server";
import { parseSplitCsv, pctText, type ShareLite } from "@/lib/writers/room-core";
import { promisesFor } from "@/lib/compose/library-server";
import { brokenPromises, pctLabel } from "@/lib/compose/library-core";

type Match = { id: string; name: string; username: string | null; avatar: string | null };

// POST /api/writers/:id/import
//   { csv }                      -> preview: each line matched to GRID members (or several to pick from)
//   { rows: [{ userId, role, pct }], confirm: true } -> writers not in the room yet are invited with the
//   split; it becomes a new split sheet version once they've all accepted (instantly if nobody is new).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!g.a.isOwner) return NextResponse.json({ error: "Only the Lead Writer can import a split sheet." }, { status: 403 });
  if (!rateLimit(`writers-import:${g.user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many imports. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { rows: memberRows, activeIds } = await writers(id, g.a.song.owner_id as string);

  if (!b.confirm) {
    const { rows, errors } = parseSplitCsv(String(b.csv ?? "").slice(0, 5000));
    const out = [];
    for (const r of rows) {
      const handle = r.who.replace(/^@/, "").toLowerCase();
      const select = "id, full_name, username, avatar_url";
      let found = (await admin.from("profiles").select(select).ilike("username", handle).limit(1)).data ?? [];
      if (!found.length) found = (await admin.from("profiles").select(select).ilike("full_name", r.who.replace(/[%_*]/g, "")).limit(5)).data ?? [];
      const matches: Match[] = [];
      for (const p of found) if (!(await blockBetween(g.user.id, p.id as string))) matches.push({ id: p.id as string, name: displayName(p), username: (p.username as string) ?? null, avatar: (p.avatar_url as string) ?? null });
      out.push({ ...r, matches, inRoom: matches.length === 1 && activeIds.includes(matches[0].id) });
    }
    return NextResponse.json({ rows: out, errors });
  }

  const shares: ShareLite[] = (Array.isArray(b.rows) ? b.rows : []).slice(0, 20).map((s: Record<string, unknown>) => ({ userId: String(s.userId ?? ""), role: (isWriterRole(s.role) ? s.role : "other") as ShareLite["role"], pct: Number(s.pct) }));
  if (shares.some((s) => !UUID.test(s.userId))) return NextResponse.json({ error: "Pick a GRID member for every line." }, { status: 400 });
  const problem = checkShares(shares);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const broken = brokenPromises(shares, await promisesFor(id).catch(() => []));
  if (broken.length) return NextResponse.json({ error: `A share agreed when a part was added can't be cut (at least ${pctLabel(broken[0].pct)}).` }, { status: 400 });
  const newcomers = shares.filter((s) => !activeIds.includes(s.userId));
  for (const s of newcomers) if (await blockBetween(g.user.id, s.userId)) return NextResponse.json({ error: "You can't invite one of these members." }, { status: 403 });
  const stillIn = memberRows.filter((r) => r.status === "active" || r.status === "invited").map((r) => r.user_id as string);
  if (new Set([...stillIn, ...newcomers.map((s) => s.userId)]).size + 1 > MAX_MEMBERS) return NextResponse.json({ error: `A song can have up to ${MAX_MEMBERS} writers.` }, { status: 400 });

  // Everyone is already in the room: the import is a new version straight away.
  if (!newcomers.length) {
    try {
      const { version } = await createVersion(g.a.song, shares, g.user.id, "Imported from a spreadsheet");
      return NextResponse.json({ ok: true, version, invited: 0 });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't save the split sheet." }, { status: 409 });
    }
  }
  const cur = await currentSheet(id);
  const { data: prop, error: pErr } = await admin.from("writer_split_proposals").insert({ song_id: id, created_by: g.user.id, kind: "import", status: "open", shares, base_version: (cur?.sheet.version as number) ?? 0 }).select("id").single();
  if (pErr || !prop) return NextResponse.json({ error: "Couldn't save the import." }, { status: 500 });
  const now = new Date().toISOString();
  const ppl = await people([g.user.id, ...newcomers.map((s) => s.userId)]);
  for (const s of newcomers) {
    const { error } = await admin.from("writer_song_members").upsert({ song_id: id, user_id: s.userId, role: s.role, status: "invited", invited_by: g.user.id, created_at: now, proposal_id: prop.id, accepted_name: null, accepted_at: null, counter_pct: null, counter_note: null, counter_name: null, counter_at: null });
    if (error) return NextResponse.json({ error: "Couldn't send the invites." }, { status: 500 });
    await notifyServer({ userId: s.userId, type: "writers", title: `${ppl.get(g.user.id)?.name ?? "Someone"} added you to the split for “${g.a.song.title}”`, body: `As ${roleName(s.role).toLowerCase()}, ${pctText(s.pct)} of the song. Accept to sign.`, href: `/writers/${id}` }).catch(() => undefined);
  }
  await activity(id, g.user.id, `imported a split sheet and invited ${newcomers.length} writer${newcomers.length === 1 ? "" : "s"}`);
  return NextResponse.json({ ok: true, invited: newcomers.length });
}
