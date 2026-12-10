import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { currentSheet, people, sheetHash, sheetByVersion } from "@/lib/writers/server";
import { createAdminClient } from "@/lib/supabase/admin";

async function versionWithSigs(songId: string, version: number) {
  const s = await sheetByVersion(songId, version);
  if (!s) return null;
  const { data: sigs } = await createAdminClient().from("writer_split_signatures").select("user_id, typed_name, signed_at, sheet_hash").eq("sheet_id", s.sheet.id);
  return { sheet: s.sheet, shares: s.shares, sigs: sigs ?? [] };
}
import { roleName } from "@/lib/writers/core";
import { roomGuard } from "@/lib/writers/route-helpers";

export const runtime = "nodejs";

// GET /api/writers/:id/splits/pdf : the current split sheet as a PDF (members only).
// ?v=N downloads an earlier version (from the split history), with the signatures it had.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const v = Number(req.nextUrl.searchParams.get("v") ?? "");
  const cur = Number.isInteger(v) && v > 0 ? await versionWithSigs(id, v) : await currentSheet(id);
  if (!cur) return NextResponse.json({ error: "No split sheet yet." }, { status: 404 });
  const song = g.a.song;
  const hash = await sheetHash(song, cur.sheet, cur.shares);
  const ppl = await people(cur.shares.map((s) => s.user_id as string));

  const pdf: Buffer = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    doc.fillColor("#047857").fontSize(10).text("GRID WRITERS ROOM");
    doc.moveDown(0.3).fillColor("#111").fontSize(22).text("Split sheet");
    doc.moveDown(0.5).fontSize(12).text(`Song: ${song.title}`);
    if (song.genre || song.bpm || song.song_key) doc.fontSize(10).fillColor("#555").text([song.genre, song.bpm ? `${song.bpm} BPM` : null, song.song_key].filter(Boolean).join(" · "));
    doc.fillColor("#555").fontSize(10).text(`Version ${cur.sheet.version} · ${cur.sheet.status === "signed" ? `Signed by everyone and locked on ${new Date(String(cur.sheet.locked_at)).toLocaleDateString("en-GB")}` : cur.sheet.status === "superseded" ? `Replaced by a later version${cur.sheet.locked_at ? ` (was signed by everyone on ${new Date(String(cur.sheet.locked_at)).toLocaleDateString("en-GB")})` : ""}` : "Waiting for signatures"}`);
    doc.moveDown(1).fillColor("#111").fontSize(12).text("Song (composition and lyrics)", { underline: true });
    doc.moveDown(0.4);
    for (const s of cur.shares) {
      const sig = cur.sigs.find((x) => x.user_id === s.user_id && x.sheet_hash === hash);
      doc.fontSize(11).fillColor("#111").text(`${ppl.get(s.user_id as string)?.name ?? "Writer"}  ·  ${roleName(String(s.role))}  ·  ${Number(s.share_pct).toFixed(2)}%`);
      doc.fontSize(9).fillColor("#555").text(`Society: ${s.pro || "not given"}  ·  IPI: ${s.ipi || "not given"}  ·  ${sig ? `Signed as "${sig.typed_name}" on ${new Date(String(sig.signed_at)).toLocaleString("en-GB")}` : "Not signed yet"}`);
      doc.moveDown(0.4);
    }
    doc.fontSize(10).fillColor("#111").text(`Total: ${cur.shares.reduce((t, s) => t + Number(s.share_pct), 0).toFixed(2)}%`);
    doc.moveDown(1).fontSize(12).text("Recording (master)", { underline: true });
    doc.moveDown(0.3).fontSize(10).fillColor("#333").text(String(cur.sheet.master_note || "Not recorded on this sheet."));
    doc.moveDown(1.5).fontSize(8).fillColor("#777").text(`Each writer signed electronically on GRID against this exact version. Fingerprint (SHA-256): ${hash}`);
    doc.moveDown(0.3).text("Register this song with your collecting society (e.g. PRS for Music) using these exact shares. This document is a record of what the writers agreed; it is not legal advice.");
    doc.end();
  });
  const name = `${String(song.title).replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}-split-sheet-v${cur.sheet.version}.pdf`;
  return new NextResponse(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
}
