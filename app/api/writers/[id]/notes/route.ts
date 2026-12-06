import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { activity } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/notes { body } : a note or comment in the room.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-note:${g.user.id}`, 60, 10 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const body = String((await req.json().catch(() => ({}))).body ?? "").trim().slice(0, 2000);
  if (!body) return NextResponse.json({ error: "Write something first." }, { status: 400 });
  await activity(id, g.user.id, body, "note");
  return NextResponse.json({ ok: true });
}
