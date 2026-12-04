import { NextRequest, NextResponse } from "next/server";
import { qrPng, qrSignatureOk } from "@/lib/tickets/qr";

export const dynamic = "force-dynamic";

// GET /api/tickets/qr?c=<code>&s=<signature>&w=<size> : the QR image in ticket emails.
// Only codes GRID signed are drawn, so this can't be used as a general QR service.
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams;
  const code = u.get("c") ?? "", sig = u.get("s") ?? "";
  if (!code || code.length > 100 || !qrSignatureOk(code, sig)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const w = Math.min(600, Math.max(80, Number(u.get("w")) || 140));
  const png = await qrPng(code, w);
  return new NextResponse(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "private, max-age=86400", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
}
