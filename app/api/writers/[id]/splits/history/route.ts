import { NextRequest, NextResponse } from "next/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { splitHistory } from "@/lib/writers/room-server";

export const dynamic = "force-dynamic";

// GET /api/writers/:id/splits/history : every version, what changed, who made it, who signed (members only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  return NextResponse.json({ versions: await splitHistory(id) });
}
