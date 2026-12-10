import { NextRequest, NextResponse } from "next/server";
import { pickTake } from "@/lib/compose/library-server";
import { UUID, fail, signedInUser } from "@/lib/compose/library-routes";

// POST /api/compose/wanted/:rid/pick { takeId } : pick the winning take (pays the composer, adds it to your track).
export async function POST(req: NextRequest, { params }: { params: Promise<{ rid: string }> }) {
  const { rid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  if (!UUID.test(rid) || !UUID.test(String(b.takeId ?? ""))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try { return NextResponse.json({ ok: true, ...(await pickTake(u.id, rid, String(b.takeId))) }); } catch (e) { return fail(e, "compose/wanted/pick"); }
}
