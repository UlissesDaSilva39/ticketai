import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";
import { TEMPLATE_NAME } from "@/lib/writers/agreements";
import { agreementText, people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

export const runtime = "nodejs";

// GET /api/writers/:id/agreements/:aid/pdf : the agreement with its signatures (writers only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; aid: string }> }) {
  const { id, aid } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!UUID.test(aid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: agr } = await admin.from("writer_agreements").select("*").eq("id", aid).eq("song_id", id).maybeSingle();
  if (!agr) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const text = await agreementText(g.a.song, agr);
  const [{ data: parties }, { data: sigs }] = await Promise.all([
    admin.from("writer_agreement_parties").select("user_id, party_label").eq("agreement_id", aid),
    admin.from("writer_agreement_signatures").select("user_id, typed_name, body_hash, signed_at").eq("agreement_id", aid),
  ]);
  const ppl = await people((parties ?? []).map((p) => p.user_id as string));
  const pdf: Buffer = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    doc.fillColor("#047857").fontSize(10).text("GRID WRITERS ROOM");
    doc.moveDown(0.3).fillColor("#111").fontSize(9).text(text, { lineGap: 2 });
    doc.moveDown(1).fontSize(11).text("Signatures", { underline: true }).moveDown(0.3);
    for (const p of parties ?? []) {
      const s = (sigs ?? []).find((x) => x.user_id === p.user_id && x.body_hash === agr.body_hash);
      doc.fontSize(9).fillColor("#111").text(`${p.party_label}: ${ppl.get(p.user_id as string)?.name ?? "Party"} · ${s ? `signed as "${s.typed_name}" on ${new Date(String(s.signed_at)).toLocaleString("en-GB")}` : agr.status === "draft" ? "draft, not sent" : "not signed yet"}`);
    }
    if (agr.body_hash) doc.moveDown(0.6).fontSize(7).fillColor("#777").text(`Fingerprint (SHA-256) of the text above: ${agr.body_hash}`);
    doc.end();
  });
  const name = `${String(g.a.song.title).replace(/[^a-z0-9]+/gi, "-").slice(0, 50)}-${TEMPLATE_NAME[agr.template as "cowrite"].replace(/[^a-z0-9]+/gi, "-")}-v${agr.version}.pdf`;
  return new NextResponse(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
}
