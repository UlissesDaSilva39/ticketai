import { NextRequest, NextResponse } from "next/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { libraryEarnings, offersForTrack, promisesFor } from "@/lib/compose/library-server";
import { feeRateFor } from "@/lib/compose/library-core";
import { getEntitlements } from "@/lib/entitlements/server";

export const dynamic = "force-dynamic";

// GET /api/compose/:id/offers : your library offers for this track's parts, your earnings, your fee rate and promised shares.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const [offers, earnings, ent, promises] = await Promise.all([
    offersForTrack(id, g.user.id).catch(() => []), libraryEarnings(g.user.id).catch(() => null),
    getEntitlements(g.user.id).catch(() => null), promisesFor(id).catch(() => []),
  ]);
  return NextResponse.json({ offers, earnings, feeRate: feeRateFor(ent?.tier), promises });
}
