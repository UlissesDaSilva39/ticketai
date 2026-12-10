import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { checkOffer } from "@/lib/compose/library-core";
import { closeOffer, offerPart } from "@/lib/compose/library-server";
import { UUID, fail, signedInUser } from "@/lib/compose/library-routes";

// PUT /api/compose/:id/parts/:pid/offer { price, exclusive?, split } : offer your part in the library (or update the offer).
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(id) || !UUID.test(pid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-offer:${u.id}`, 40, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const o = checkOffer(await req.json().catch(() => ({})));
  if (typeof o === "string") return NextResponse.json({ error: o }, { status: 400 });
  try { return NextResponse.json({ ok: true, ...(await offerPart(u.id, id, pid, o)) }); } catch (e) { return fail(e, "compose/offer"); }
}

// DELETE /api/compose/:id/parts/:pid/offer { listingId } : take your part out of the library.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  if (!UUID.test(id) || !UUID.test(pid) || !UUID.test(String(b.listingId ?? ""))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try { await closeOffer(u.id, String(b.listingId)); return NextResponse.json({ ok: true }); } catch (e) { return fail(e, "compose/offer"); }
}
