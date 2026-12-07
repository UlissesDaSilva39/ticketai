import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { createServerSupabase } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { loadEpk } from "@/lib/epk/server";

export const runtime = "nodejs";
const gbp = (n: number) => `£${(n / 100).toFixed(n % 100 ? 2 : 0)}`;

// GET /api/epk/:username/pdf : a one-page press kit PDF (same visibility as the public EPK).
export async function GET(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(username)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`epk-pdf:${clientIp(req.headers)}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const e = await loadEpk(username, user?.id ?? null);
  if (!e) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const origin = new URL(req.url).origin;

  const pdf: Buffer = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    doc.fillColor("#047857").fontSize(10).text("GRID · ELECTRONIC PRESS KIT");
    doc.moveDown(0.3).fillColor("#111").fontSize(26).text(e.name);
    if (e.headline) doc.fontSize(11).fillColor("#555").text(e.headline);
    const s = e.stats;
    doc.moveDown(0.6).fontSize(10).fillColor("#111").text([`${s.followers} followers on GRID`, s.gigs ? `${s.gigs} gigs booked on GRID` : null, s.rating ? `${s.rating.toFixed(1)} stars from ${s.reviews} reviews` : null, s.remixes ? `${s.remixes} official remixes` : null].filter(Boolean).join("   ·   "));
    if (e.bio) { doc.moveDown(1).fontSize(12).fillColor("#111").text("Bio", { underline: true }); doc.moveDown(0.3).fontSize(10).fillColor("#333").text(e.bio.slice(0, 1500)); }
    if (e.press.highlights.length) { doc.moveDown(1).fontSize(12).fillColor("#111").text("Highlights", { underline: true }); doc.moveDown(0.3); for (const h of e.press.highlights) doc.fontSize(10).fillColor("#333").text(`•  ${h.text}${h.url ? `  (${h.url})` : ""}`); }
    if (e.services.length) { doc.moveDown(1).fontSize(12).fillColor("#111").text("Book", { underline: true }); doc.moveDown(0.3); for (const sv of e.services) doc.fontSize(10).fillColor("#333").text(`•  ${sv.title}${sv.fromPence ? `  from ${gbp(sv.fromPence)}` : ""}`); doc.fontSize(9).fillColor("#555").text("Bookings are paid through GRID and held until the gig is done."); }
    if (e.tracks.length) { doc.moveDown(1).fontSize(12).fillColor("#111").text("Music", { underline: true }); doc.moveDown(0.3); for (const t of e.tracks) doc.fontSize(10).fillColor("#333").text(`•  ${t.title}${t.note ? `  (${t.note})` : ""}`); }
    if (e.upcoming.length) { doc.moveDown(1).fontSize(12).fillColor("#111").text("Upcoming", { underline: true }); doc.moveDown(0.3); for (const u of e.upcoming) doc.fontSize(10).fillColor("#333").text(`•  ${u.when.slice(0, 10)}  ${u.title}${u.where ? `, ${u.where}` : ""}`); }
    if (e.links.length) { doc.moveDown(1).fontSize(12).fillColor("#111").text("Links", { underline: true }); doc.moveDown(0.3); for (const l of e.links) doc.fontSize(10).fillColor("#333").text(`${l.label}: ${l.href}`); }
    if (e.press.riderUrl) doc.moveDown(0.6).fontSize(10).fillColor("#333").text(`Tech rider: ${e.press.riderUrl}`);
    doc.moveDown(1.5).fontSize(10).fillColor("#047857").text(`Full EPK, music and booking: ${origin}/epk/${e.username}`);
    doc.end();
  });
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${e.username}-press-kit.pdf"`, "Cache-Control": "no-store" } });
}
