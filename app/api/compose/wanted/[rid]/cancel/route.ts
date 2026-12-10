import { NextRequest, NextResponse } from "next/server";
import { cancelRequest } from "@/lib/compose/library-server";
import { UUID, fail, signedInUser } from "@/lib/compose/library-routes";

// POST /api/compose/wanted/:rid/cancel : close your request before picking a take (full refund).
export async function POST(_req: NextRequest, { params }: { params: Promise<{ rid: string }> }) {
  const { rid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(rid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try { await cancelRequest(u.id, rid); return NextResponse.json({ ok: true }); } catch (e) { return fail(e, "compose/wanted/cancel"); }
}
