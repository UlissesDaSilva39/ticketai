import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { roomGuard } from "@/lib/writers/route-helpers";
import { activity } from "@/lib/writers/server";
import { partLabel } from "@/lib/compose/core";

const UUID = /^[0-9a-f-]{36}$/i;

// DELETE /api/compose/:id/parts/:pid : take a part out of the track (who uploaded it, or the track owner). It stays in the history.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!UUID.test(pid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: p } = await admin.from("compose_parts").select("id, part, uploader_id, removed").eq("id", pid).eq("song_id", id).maybeSingle();
  if (!p || p.removed) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (p.uploader_id !== g.user.id && !g.a.isOwner) return NextResponse.json({ error: "Only the person who added it, or the track owner, can remove a part." }, { status: 403 });
  const { error } = await admin.from("compose_parts").update({ removed: true, is_current: false }).eq("id", pid);
  if (error) return NextResponse.json({ error: "Couldn't remove it. Try again." }, { status: 500 });
  await activity(id, g.user.id, `removed ${partLabel(p.part as string).toLowerCase()}`);
  return NextResponse.json({ ok: true });
}
