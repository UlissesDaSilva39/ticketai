import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { activity } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/stage { stage: "registered" } : any writer marks the song as registered with their society.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  if (b.stage !== "registered") return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
  if (g.a.song.stage !== "splits_agreed") return NextResponse.json({ error: "Agree the splits first." }, { status: 400 });
  await createAdminClient().from("writer_songs").update({ stage: "registered", updated_at: new Date().toISOString() }).eq("id", id).eq("stage", "splits_agreed");
  await activity(id, g.user.id, "marked the song as registered with their society");
  return NextResponse.json({ ok: true });
}
