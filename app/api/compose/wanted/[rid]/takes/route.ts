import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { sendTake, takesFor } from "@/lib/compose/library-server";
import { UUID, fail, signedInUser } from "@/lib/compose/library-routes";

export const dynamic = "force-dynamic";

// GET /api/compose/wanted/:rid/takes : the requester listens to the takes.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ rid: string }> }) {
  const { rid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(rid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try { return NextResponse.json({ takes: await takesFor(u.id, rid) }); } catch (e) { return fail(e, "compose/wanted/takes"); }
}

// POST /api/compose/wanted/:rid/takes { path, note? } : send your take (one per composer; sending again replaces it).
export async function POST(req: NextRequest, { params }: { params: Promise<{ rid: string }> }) {
  const { rid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(rid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-take:${u.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many takes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const note = String(b.note ?? "").trim().slice(0, 500) || null;
  try { await sendTake(u.id, rid, String(b.path ?? ""), note); return NextResponse.json({ ok: true }); } catch (e) { return fail(e, "compose/wanted/takes"); }
}
