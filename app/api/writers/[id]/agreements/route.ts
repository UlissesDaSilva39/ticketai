import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { checkArranger, checkCowrite, TEMPLATE_NAME, type ArrangerFields, type CowriteFields, type Template } from "@/lib/writers/agreements";
import { activity, currentSheet, writers } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/agreements { template, fields } : start a draft agreement from a template.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-agr:${g.user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many agreements. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const template = b.template as Template;
  const admin = createAdminClient();
  const song = g.a.song;
  let fields: CowriteFields | ArrangerFields;
  let parties: { userId: string; label: string }[];

  if (template === "cowrite") {
    const cur = await currentSheet(id);
    if (!cur || cur.sheet.status !== "signed") return NextResponse.json({ error: "Everyone needs to sign the split sheet first. The agreement is built from it." }, { status: 400 });
    fields = { sheetVersion: cur.sheet.version as number, leadId: song.owner_id as string, outsideLimitPence: Math.round(Number(b.fields?.outsideLimitPence ?? 50000)), approvalPct: Math.round(Number(b.fields?.approvalPct ?? 75)), samples: String(b.fields?.samples ?? "").trim().slice(0, 500) };
    const problem = checkCowrite(fields);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    parties = cur.shares.map((s) => ({ userId: s.user_id as string, label: "Writer" }));
  } else if (template === "arranger") {
    const { activeIds } = await writers(id, song.owner_id as string);
    const f = b.fields ?? {};
    fields = { arrangerId: String(f.arrangerId ?? ""), work: String(f.work ?? "").trim().slice(0, 300), deliverBy: String(f.deliverBy ?? ""), format: String(f.format ?? "").trim().slice(0, 120), feePence: Math.round(Number(f.feePence ?? 0)), revisions: Math.round(Number(f.revisions ?? 2)), option: f.option === "share" ? "share" : "buyout", sharePct: Number(f.sharePct ?? 0) };
    if (!UUID.test(fields.arrangerId) || !activeIds.includes(fields.arrangerId)) return NextResponse.json({ error: "The arranger must be a writer who has joined this song." }, { status: 400 });
    if (activeIds.length < 2) return NextResponse.json({ error: "Invite the arranger to the song first." }, { status: 400 });
    const problem = checkArranger(fields);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    const arranger = fields.arrangerId;
    parties = [{ userId: arranger, label: "Arranger" }, ...activeIds.filter((x) => x !== arranger).map((x) => ({ userId: x, label: "Commissioning Writer" }))];
  } else return NextResponse.json({ error: "Pick a template." }, { status: 400 });

  const { count } = await admin.from("writer_agreements").select("id", { count: "exact", head: true }).eq("song_id", id).eq("template", template);
  const { data: agr, error } = await admin.from("writer_agreements").insert({ song_id: id, template, version: (count ?? 0) + 1, status: "draft", fields, created_by: g.user.id }).select("id").single();
  if (error || !agr) return NextResponse.json({ error: "Agreements are being set up. Try again soon." }, { status: 503 });
  await admin.from("writer_agreement_parties").insert(parties.map((p) => ({ agreement_id: agr.id, user_id: p.userId, party_label: p.label })));
  await activity(id, g.user.id, `started a draft ${TEMPLATE_NAME[template]}`);
  return NextResponse.json({ id: agr.id });
}
