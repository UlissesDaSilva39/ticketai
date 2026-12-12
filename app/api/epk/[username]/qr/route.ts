import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// GET /api/epk/:username/qr : a PNG QR code that opens the public press kit (for flyers, riders and posters).
export async function GET(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(username)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`epk-qr:${clientIp(req.headers)}`, 60, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const link = `${new URL(req.url).origin}/epk/${encodeURIComponent(username)}`;
  const png = await QRCode.toBuffer(link, { type: "png", width: 800, margin: 2, errorCorrectionLevel: "M", color: { dark: "#052e22", light: "#ffffff" } });
  return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="${username}-epk-qr.png"`, "Cache-Control": "public, max-age=86400" } });
}
