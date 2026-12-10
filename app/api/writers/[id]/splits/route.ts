import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { notifyServer } from "@/lib/notify-server";
import { checkShares, isWriterRole, type ShareInput } from "@/lib/writers/core";
import { activity, currentSheet, people, writers } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { promisesFor } from "@/lib/compose/library-server";
import { brokenPromises, pctLabel } from "@/lib/compose/library-core";

// POST /api/writers/:id/splits { shares: [{ userId, role, pct, pro?, ipi? }], masterNote? }
// Proposes a new version of the split sheet. Any writer can propose; everyone named must sign it.
// The previous version is kept (superseded), so every change has a history.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-split:${g.user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const shares: ShareInput[] = (Array.isArray(b.shares) ? b.shares : []).slice(0, 20).map((s: Record<string, unknown>) => ({
    userId: String(s.userId ?? ""), role: (isWriterRole(s.role) ? s.role : "other") as ShareInput["role"],
    pct: Number(s.pct), pro: String(s.pro ?? "").trim().slice(0, 40) || null, ipi: String(s.ipi ?? "").replace(/\s/g, "") || null,
  }));
  const problem = checkShares(shares);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const song = g.a.song;
  const { activeIds } = await writers(id, song.owner_id as string);
  if (shares.some((s) => !activeIds.includes(s.userId))) return NextResponse.json({ error: "Only writers who have joined the song can be on the split sheet." }, { status: 400 });
  // Shares agreed in the Compose Room parts library or Parts wanted can't be dropped or cut.
  const broken = brokenPromises(shares, await promisesFor(id).catch(() => []));
  if (broken.length) {
    const ppl0 = await people(broken.map((x) => x.userId));
    return NextResponse.json({ error: broken.map((x) => `${ppl0.get(x.userId)?.name ?? "A composer"} must have at least ${pctLabel(x.pct)} (agreed when their part was added).`).join(" ") }, { status: 400 });
  }
  const masterNote = String(b.masterNote ?? "").trim().slice(0, 300) || null;

  const admin = createAdminClient();
  const cur = await currentSheet(id);
  const version = ((cur?.sheet.version as number) ?? 0) + 1;
  const { data: sheet, error } = await admin.from("writer_split_sheets").insert({ song_id: id, version, status: "pending", master_note: masterNote, created_by: g.user.id }).select("id").single();
  if (error || !sheet) return NextResponse.json({ error: error?.code === "23505" ? "Someone else just changed the split sheet. Reload and try again." : "Couldn't save the split sheet." }, { status: error?.code === "23505" ? 409 : 500 });
  const { error: sErr } = await admin.from("writer_split_shares").insert(shares.map((s) => ({ sheet_id: sheet.id, user_id: s.userId, role: s.role, share_pct: s.pct, pro: s.pro, ipi: s.ipi })));
  if (sErr) { await admin.from("writer_split_sheets").delete().eq("id", sheet.id); return NextResponse.json({ error: "Couldn't save the shares." }, { status: 500 }); }
  if (cur) await admin.from("writer_split_sheets").update({ status: "superseded" }).eq("id", cur.sheet.id);
  if (song.stage === "splits_agreed") await admin.from("writer_songs").update({ stage: "writing", updated_at: new Date().toISOString() }).eq("id", id);
  await activity(id, g.user.id, `proposed split sheet v${version}`);
  const ppl = await people([g.user.id]);
  for (const s of shares) if (s.userId !== g.user.id) await notifyServer({ userId: s.userId, type: "writers", title: `Please sign the split sheet for “${song.title}”`, body: `${ppl.get(g.user.id)?.name ?? "A co-writer"} proposed version ${version}. Your share: ${s.pct}%.`, href: `/writers/${id}?tab=splits` }).catch(() => undefined);
  return NextResponse.json({ ok: true, version });
}
