// Server-only: the press kit as a designed, 1–2 page A4 PDF with a QR code back to the live EPK.
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import type { Epk } from "./server";

const G = { ink: "#111827", body: "#374151", mute: "#6b7280", line: "#e5e7eb", soft: "#f4f2ee", green: "#059669", dark: "#052e22", deep: "#064e3b", mint: "#a7f3d0", pale: "#d1fae5" };
const W = 595.28, M = 40, BOTTOM = 790;
const gbp = (n: number) => `£${(n / 100).toLocaleString("en-GB", { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const compact = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "")}k` : n.toLocaleString("en-GB"));
const LATIN = /[^\x20-\x7E\xA0-\xFF–—‘’“”•…€\n]/g;
/** The built-in PDF fonts only cover Western European letters: keep accents where we can, drop the rest. */
export const pdfText = (s: string) => s.normalize("NFC").replace(LATIN, (c) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(LATIN, ""));

/**
 * Only images in GRID's own storage go into the PDF (never fetch arbitrary links from the server),
 * and only PNG or JPEG, which is all PDFs can embed directly.
 */
export async function storageImage(url: string | null, storageOrigin: string | null): Promise<Buffer | null> {
  if (!url || !storageOrigin) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.origin !== storageOrigin || !u.pathname.startsWith("/storage/v1/object/public/")) return null;
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(4000), redirect: "error" });
    if (!r.ok || Number(r.headers.get("content-length") || 0) > 6e6) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > 6e6) return null;
    const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    return png || jpg ? b : null;
  } catch { return null; }
}

export async function epkPdf(e: Epk, origin: string): Promise<Buffer> {
  const link = `${origin}/epk/${e.username}`;
  const shown = link.replace(/^https?:\/\//, "");
  const storageOrigin = (() => { try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "").origin; } catch { return null; } })();
  const [qr, avatar, cover, ...photos] = await Promise.all([
    QRCode.toBuffer(link, { type: "png", width: 400, margin: 1, errorCorrectionLevel: "M", color: { dark: G.dark, light: "#ffffff" } }),
    storageImage(e.avatar, storageOrigin),
    storageImage(e.cover, storageOrigin),
    ...e.press.photos.slice(0, 3).map((p) => storageImage(p, storageOrigin)),
  ]);
  const pics = photos.filter((p): p is Buffer => !!p);
  const first = pdfText(e.name.split(" ")[0]);
  const name = pdfText(e.name);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: `${name}: press kit`, Author: name, Creator: "GRID" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    const T = (s: string) => pdfText(s);
    const img = (b: Buffer, x: number, y: number, w: number, h: number, r: number) => { try { doc.save().roundedRect(x, y, w, h, r).clip().image(b, x, y, { cover: [w, h], align: "center", valign: "center" }).restore(); return true; } catch { doc.restore(); return false; } };
    const heading = (t: string, x: number, y: number, w: number) => { doc.font("Helvetica-Bold").fontSize(8).fillColor(G.green).text(t.toUpperCase(), x, y, { width: w, characterSpacing: 1.2 }); return doc.y + 6; };
    let page = 1;
    const footer = () => {
      doc.save().moveTo(M, 806).lineTo(W - M, 806).lineWidth(0.5).strokeColor(G.line).stroke().restore();
      doc.font("Helvetica-Bold").fontSize(8).fillColor(G.green).text("GRID", M, 814, { continued: true, lineBreak: false }).font("Helvetica").fillColor(G.mute).text(`  ·  Electronic press kit  ·  ${shown}`, { link, lineBreak: false });
      doc.text(String(page), W - M - 30, 814, { width: 30, align: "right", lineBreak: false });
    };

    // ---- Page 1 header band
    doc.rect(0, 0, W, 230).fill(G.dark);
    if (cover) { doc.save().rect(0, 0, W, 230).clip().opacity(0.18); try { doc.image(cover, W - 320, 0, { cover: [320, 230] }); } catch { /* skip */ } doc.restore(); }
    if (!(avatar && img(avatar, M, 40, 150, 150, 14))) {
      doc.roundedRect(M, 40, 150, 150, 14).fill(G.deep);
      doc.font("Helvetica-Bold").fontSize(64).fillColor("#fff").text(name.slice(0, 1).toUpperCase(), M, 78, { width: 150, align: "center" });
    }
    const tx = M + 172, tw = W - M - tx;
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#6ee7b7").text("ELECTRONIC PRESS KIT", tx, 50, { characterSpacing: 1.6 });
    doc.font("Helvetica-Bold").fontSize(name.length > 22 ? 24 : 32).fillColor("#fff").text(name, tx, 64, { width: tw, height: 80, ellipsis: true });
    const tagline = e.tagline ?? e.headline;
    if (tagline) doc.font("Helvetica").fontSize(12).fillColor(G.pale).text(T(tagline), tx, doc.y + 2, { width: tw, height: 32, ellipsis: true });
    const tags = [e.city, ...(e.genres ?? [])].filter(Boolean).map((s) => T(s!));
    if (tags.length) doc.fontSize(10).fillColor(G.mint).text(tags.join("   ·   "), tx, doc.y + 5, { width: tw, height: 14, ellipsis: true });
    if (e.services.length) {
      doc.roundedRect(tx, 162, 112, 22, 11).fill("#065f46");
      doc.circle(tx + 13, 173, 3.5).fill("#34d399");
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#fff").text("Taking bookings", tx + 22, 169, { lineBreak: false });
    }

    // ---- Number tiles
    const s = e.stats;
    const stats = [
      s.followers ? [compact(s.followers), "followers on GRID"] : null,
      s.gigs ? [String(s.gigs), "gigs booked on GRID"] : null,
      s.rating ? [s.rating.toFixed(1), `stars from ${s.reviews} review${s.reviews === 1 ? "" : "s"}`] : null,
      s.licences ? [String(s.licences), "licences sold"] : null,
      s.remixes ? [String(s.remixes), "official remixes"] : null,
    ].filter(Boolean).slice(0, 4) as string[][];
    const sw = (W - 2 * M - (stats.length - 1) * 10) / stats.length;
    stats.forEach(([v, l], i) => {
      const x = M + i * (sw + 10);
      doc.roundedRect(x, 250, sw, 54, 8).fill(G.soft);
      doc.font("Helvetica-Bold").fontSize(18).fillColor(G.ink).text(v, x + 12, 259, { width: sw - 20, lineBreak: false });
      doc.font("Helvetica").fontSize(8).fillColor(G.mute).text(l, x + 12, 282, { width: sw - 20, lineBreak: false });
    });

    // ---- Right column: booking box with prices and the QR code
    const LX = M, LW = 318, RX = M + LW + 22, RW = W - M - RX, TOP = 330;
    const svc = e.services.slice(0, 4);
    const BH = 32 + (svc.length ? (e.fromPence ? 38 : 0) + svc.length * 28 + 50 : 40) + 150 + 12;
    doc.roundedRect(RX, TOP, RW, BH, 10).lineWidth(1).fillAndStroke("#ffffff", G.line);
    doc.roundedRect(RX, TOP, RW, 6, 3).fill(G.green);
    let ry = heading(`Book ${first}`, RX + 14, TOP + 18, RW - 28);
    if (svc.length) {
      if (e.fromPence) { doc.font("Helvetica").fontSize(9).fillColor(G.mute).text("from ", RX + 14, ry + 8, { continued: true }).font("Helvetica-Bold").fontSize(22).fillColor(G.ink).text(gbp(e.fromPence)); ry = doc.y + 8; }
      for (const sv of svc) {
        doc.moveTo(RX + 14, ry).lineTo(RX + RW - 14, ry).lineWidth(0.5).strokeColor(G.line).stroke();
        doc.font("Helvetica").fontSize(9.5).fillColor(G.ink).text(T(sv.title), RX + 14, ry + 8, { width: RW - 86, height: 12, ellipsis: true });
        doc.font("Helvetica-Bold").fontSize(9.5).text(sv.fromPence ? gbp(sv.fromPence) : "Ask", RX + RW - 70, ry + 8, { width: 56, align: "right" });
        ry += 28;
      }
      doc.roundedRect(RX + 14, ry + 4, RW - 28, 34, 6).fill("#ecfdf5");
      doc.font("Helvetica").fontSize(8).fillColor(G.deep).text("Pay through GRID: the money is held until the gig is done.", RX + 22, ry + 11, { width: RW - 44 });
      ry += 50;
    } else {
      doc.font("Helvetica").fontSize(9.5).fillColor(G.body).text(`Message ${first} on GRID about dates and fees.`, RX + 14, ry + 6, { width: RW - 28 });
      ry = doc.y + 14;
    }
    doc.image(qr, RX + (RW - 110) / 2, ry + 4, { width: 110 });
    doc.font("Helvetica-Bold").fontSize(10).fillColor(G.ink).text(svc.length ? "Scan to book or listen" : "Scan to see the full press kit", RX + 14, ry + 120, { width: RW - 28, align: "center" });
    doc.font("Helvetica").fontSize(7.5).fillColor(G.green).text(shown, RX + 10, doc.y + 2, { width: RW - 20, align: "center", link });
    const later: ((x: number, y: number, w: number) => number)[] = [];
    const links = (x: number, y0: number, w: number) => {
      let yy = heading("Links", x, y0, w);
      for (const l of e.links.slice(0, 6)) {
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(G.ink).text(T(l.label), x, yy, { continued: true, width: w, height: 11, ellipsis: true }).font("Helvetica").fillColor(G.mute).text("  " + T(l.href.replace(/^https?:\/\/(www\.)?/, "")), { link: l.href });
        yy = doc.y + 3;
      }
      return yy + 18;
    };
    if (e.links.length) { if (TOP + BH + 16 + 20 + e.links.slice(0, 6).length * 14 < BOTTOM) links(RX, TOP + BH + 16, RW); else later.push(links); }

    // ---- Left column: About, Highlights, Music (whatever doesn't fit moves to page 2)
    let y = TOP;
    const bio = e.bio ? T(e.bio.trim()) : "";
    if (bio) {
      y = heading("About", LX, y, LW);
      const clip = bio.length > 900 ? `${bio.slice(0, 880).replace(/\s+\S*$/, "")}…` : bio;
      doc.font("Helvetica").fontSize(10).fillColor(G.body).text(clip, LX, y, { width: LW, lineGap: 3 });
      y = doc.y + 18;
    }
    const highlights = (x: number, y0: number, w: number) => {
      let yy = heading("Highlights", x, y0, w);
      for (const h of e.press.highlights.slice(0, 6)) {
        const start = yy;
        doc.font("Helvetica-Bold").fontSize(10).fillColor(G.ink).text(T(h.text), x + 10, yy + 1, { width: w - 10 });
        if (h.url) { let host = h.url; try { host = new URL(h.url).hostname.replace(/^www\./, ""); } catch { /* keep */ } doc.font("Helvetica").fontSize(8.5).fillColor(G.green).text(T(host), x + 10, doc.y + 1, { link: h.url }); }
        doc.rect(x, start, 2.5, doc.y - start).fill(G.green);
        yy = doc.y + 9;
      }
      return yy + 9;
    };
    const music = (x: number, y0: number, w: number) => {
      let yy = heading("Music", x, y0, w);
      for (const t of e.tracks.slice(0, 5)) {
        doc.circle(x + 8, yy + 8, 8).fill(G.dark);
        doc.save().translate(x + 5.5, yy + 4).path("M0 0 L7 4 L0 8 Z").fill("#fff").restore();
        doc.font("Helvetica-Bold").fontSize(10).fillColor(G.ink).text(T(t.title), x + 24, yy, { width: w - 24, height: 13, ellipsis: true });
        if (t.note) doc.font("Helvetica").fontSize(8.5).fillColor(G.mute).text(T(t.note), x + 24, doc.y, { width: w - 24 });
        yy = Math.max(doc.y, yy + 16) + 8;
      }
      return yy + 9;
    };
    // Measured before drawing so nothing runs into the footer.
    doc.font("Helvetica-Bold").fontSize(10);
    const hiH = 24 + e.press.highlights.slice(0, 6).reduce((t, h) => t + doc.heightOfString(T(h.text), { width: LW - 10 }) + (h.url ? 12 : 0) + 10, 0) + 9;
    const muH = 24 + e.tracks.slice(0, 5).length * 34 + 9;
    const blocks: [number, typeof music][] = [];
    if (e.press.highlights.length) blocks.push([hiH, highlights]);
    if (e.tracks.length) blocks.push([muH, music]);
    const leftDeferred: typeof later = [];
    for (const [h, fn] of blocks) { if (!leftDeferred.length && y + h < BOTTOM) y = fn(LX, y, LW); else leftDeferred.push(fn); }
    later.unshift(...leftDeferred);
    footer();

    // ---- Page 2: gigs, photos, rider, anything that didn't fit, and a closing call to book
    const hasMore = later.length || e.upcoming.length || pics.length || e.press.riderUrl;
    if (hasMore) {
      doc.addPage(); page = 2;
      doc.rect(0, 0, W, 54).fill(G.dark);
      doc.font("Helvetica-Bold").fontSize(14).fillColor("#fff").text(name, M, 20, { continued: true, lineBreak: false }).font("Helvetica").fontSize(10).fillColor(G.mint).text("   press kit", { lineBreak: false });
      y = 80;
      const full = W - 2 * M;
      // Very full press kits carry on to another page instead of running into the footer.
      const room = (h: number) => { if (y + h > BOTTOM) { footer(); doc.addPage(); page += 1; y = 50; } };
      for (const fn of later) { room(160); y = fn(M, y, full); }
      if (e.upcoming.length) {
        room(80);
        y = heading("Upcoming gigs & sessions", M, y, full);
        for (const u of e.upcoming) {
          room(52);
          const d = new Date(u.when);
          const dd = d.toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit" });
          const mm = d.toLocaleString("en-GB", { timeZone: "Europe/London", month: "short" }).toUpperCase();
          const tm = d.toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit" });
          doc.roundedRect(M, y, 46, 40, 6).fill(G.deep);
          doc.font("Helvetica-Bold").fontSize(15).fillColor("#fff").text(dd, M, y + 6, { width: 46, align: "center" });
          doc.fontSize(7).fillColor(G.mint).text(mm, M, y + 25, { width: 46, align: "center", characterSpacing: 1 });
          doc.font("Helvetica-Bold").fontSize(11).fillColor(G.ink).text(T(u.title), M + 60, y + 7, { width: full - 60, height: 14, ellipsis: true });
          doc.font("Helvetica").fontSize(9).fillColor(G.mute).text(T([tm, u.where].filter(Boolean).join("  ·  ")), M + 60, doc.y + 1, { width: full - 60 });
          y += 52;
        }
        y += 14;
      }
      if (pics.length) {
        room(((W - 2 * M - 20) / 3) * 0.75 + 50);
        y = heading("Press photos", M, y, full);
        const pw = (full - 20) / 3, ph = pw * 0.75;
        pics.forEach((p, i) => img(p, M + i * (pw + 10), y, pw, ph, 6));
        y += ph + 8;
        doc.font("Helvetica").fontSize(8).fillColor(G.mute).text(`More photos are on the online press kit. Free to use for press and gig promotion; credit ${name}.`, M, y, { width: full });
        y = doc.y + 18;
      } else if (e.press.photos.length) {
        doc.font("Helvetica").fontSize(9).fillColor(G.body).text("Press photos are on the online press kit.", M, y, { width: full });
        y = doc.y + 18;
      }
      if (e.press.riderUrl) {
        room(40);
        y = heading("Tech rider", M, y, full);
        doc.font("Helvetica").fontSize(10).fillColor(G.body).text("Download it from the online press kit: ", M, y, { continued: true }).fillColor(G.green).text(shown, { link });
        y = doc.y + 18;
      }
      if (y + 110 < BOTTOM) {
        y += 12;
        doc.roundedRect(M, y, full, 96, 12).fill(G.soft);
        doc.image(qr, M + 16, y + 13, { width: 70 });
        doc.font("Helvetica-Bold").fontSize(16).fillColor(G.ink).text(`Book ${first} on GRID`, M + 104, y + 18, { width: full - 124 });
        doc.font("Helvetica").fontSize(9.5).fillColor(G.body).text(`See live prices and dates, listen to the music and send a booking request. Payment is held by GRID until the gig is done.`, M + 104, doc.y + 4, { width: full - 124 });
        doc.font("Helvetica-Bold").fontSize(9).fillColor(G.green).text(shown, M + 104, doc.y + 6, { link });
      }
      footer();
    }
    doc.end();
  });
}
