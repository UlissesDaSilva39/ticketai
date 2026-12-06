import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { checkArranger, checkCowrite, TEMPLATE_NAME, type ArrangerFields, type CowriteFields } from "@/lib/writers/agreements";
import { activity, agreementText, currentSheet, people, sha256 } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

async function load(id: string, aid: string) {
  if (!UUID.test(aid)) return null;
  const admin = createAdminClient();
  const { data: agr } = await admin.from("writer_agreements").select("*").eq("id", aid).eq("song_id", id).maybeSingle();
  if (!agr) return null;
  const [{ data: parties }, { data: sigs }] = await Promise.all([
    admin.from("writer_agreement_parties").select("user_id, party_label").eq("agreement_id", aid),
    admin.from("writer_agreement_signatures").select("user_id, typed_name, body_hash, signed_at").eq("agreement_id", aid),
  ]);
  return { agr, parties: parties ?? [], sigs: sigs ?? [] };
}

// GET /api/writers/:id/agreements/:aid : the agreement text, parties and signatures (writers only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; aid: string }> }) {
  const { id, aid } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const d = await load(id, aid);
  if (!d) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const text = await agreementText(g.a.song, d.agr);
  const ppl = await people(d.parties.map((p) => p.user_id as string));
  return NextResponse.json({
    id: d.agr.id, template: d.agr.template, name: TEMPLATE_NAME[d.agr.template as "cowrite" | "arranger"], version: d.agr.version, status: d.agr.status, fields: d.agr.fields,
    createdBy: d.agr.created_by, mine: d.agr.created_by === g.user.id, text, hash: d.agr.body_hash,
    parties: d.parties.map((p) => {
      const sig = d.sigs.find((s) => s.user_id === p.user_id && s.body_hash === d.agr.body_hash);
      return { ...ppl.get(p.user_id as string), label: p.party_label, signedAt: sig?.signed_at ?? null, typedName: sig?.typed_name ?? null };
    }),
  }, { headers: { "cache-control": "no-store" } });
}

// PATCH /api/writers/:id/agreements/:aid { fields } | { action: "send" | "void" }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; aid: string }> }) {
  const { id, aid } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const d = await load(id, aid);
  if (!d) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (d.agr.created_by !== g.user.id && !g.a.isOwner) return NextResponse.json({ error: "Only the writer who started this agreement can change it." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();

  if (b.action === "void") {
    if (d.agr.status !== "draft" && d.agr.status !== "pending") return NextResponse.json({ error: "Signed agreements can't be cancelled. Make a new version instead." }, { status: 400 });
    await admin.from("writer_agreements").update({ status: "void" }).eq("id", aid);
    await activity(id, g.user.id, `cancelled ${TEMPLATE_NAME[d.agr.template as "cowrite"]} v${d.agr.version}`);
    return NextResponse.json({ ok: true });
  }
  if (d.agr.status !== "draft") return NextResponse.json({ error: "This agreement has been sent. Cancel it and start a new version to change it." }, { status: 400 });

  if (b.fields) {
    const merged = { ...(d.agr.fields as object), ...b.fields } as CowriteFields & ArrangerFields;
    if (d.agr.template === "cowrite") {
      const f: CowriteFields = { sheetVersion: (d.agr.fields as CowriteFields).sheetVersion, leadId: (d.agr.fields as CowriteFields).leadId, outsideLimitPence: Math.round(Number(merged.outsideLimitPence)), approvalPct: Math.round(Number(merged.approvalPct)), samples: String(merged.samples ?? "").trim().slice(0, 500) };
      const p = checkCowrite(f); if (p) return NextResponse.json({ error: p }, { status: 400 });
      await admin.from("writer_agreements").update({ fields: f }).eq("id", aid);
    } else {
      const f: ArrangerFields = { arrangerId: (d.agr.fields as ArrangerFields).arrangerId, work: String(merged.work ?? "").trim().slice(0, 300), deliverBy: String(merged.deliverBy ?? ""), format: String(merged.format ?? "").trim().slice(0, 120), feePence: Math.round(Number(merged.feePence)), revisions: Math.round(Number(merged.revisions)), option: merged.option === "share" ? "share" : "buyout", sharePct: Number(merged.sharePct ?? 0) };
      const p = checkArranger(f); if (p) return NextResponse.json({ error: p }, { status: 400 });
      await admin.from("writer_agreements").update({ fields: f }).eq("id", aid);
    }
    return NextResponse.json({ ok: true });
  }

  if (b.action === "send") {
    if (d.agr.template === "cowrite") {
      const cur = await currentSheet(id);
      if (!cur || cur.sheet.status !== "signed" || cur.sheet.version !== (d.agr.fields as CowriteFields).sheetVersion) return NextResponse.json({ error: "The split sheet has changed since this draft. Start a new agreement from the latest signed split sheet." }, { status: 409 });
    }
    const text = await agreementText(g.a.song, d.agr);
    const hash = sha256(text);
    const now = new Date().toISOString();
    await admin.from("writer_agreements").update({ status: "superseded" }).eq("song_id", id).eq("template", d.agr.template).eq("status", "pending");
    await admin.from("writer_agreements").update({ status: "pending", body_text: text, body_hash: hash, sent_at: now }).eq("id", aid).eq("status", "draft");
    await activity(id, g.user.id, `sent ${TEMPLATE_NAME[d.agr.template as "cowrite"]} v${d.agr.version} to sign`);
    const name = (await people([g.user.id])).get(g.user.id)?.name ?? "A co-writer";
    for (const p of d.parties) if (p.user_id !== g.user.id) await notifyServer({ userId: p.user_id as string, type: "writers", title: `Please sign the ${TEMPLATE_NAME[d.agr.template as "cowrite"]} for “${g.a.song.title}”`, body: `${name} sent version ${d.agr.version}.`, href: `/writers/${id}?tab=agreements&a=${aid}` }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
}
