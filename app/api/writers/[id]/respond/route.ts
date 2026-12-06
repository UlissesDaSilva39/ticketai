import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { activity, people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/respond { action: "accept" | "decline" | "leave" }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id, { allowInvited: true });
  if (g instanceof NextResponse) return g;
  const action = (await req.json().catch(() => ({}))).action;
  if (g.a.isOwner) return NextResponse.json({ error: "You started this song." }, { status: 400 });
  const admin = createAdminClient();
  if (action === "accept" && g.a.status === "invited") {
    await admin.from("writer_song_members").update({ status: "active" }).eq("song_id", id).eq("user_id", g.user.id);
    await activity(id, g.user.id, "joined the song");
    const name = (await people([g.user.id])).get(g.user.id)?.name ?? "A writer";
    await notifyServer({ userId: g.a.song.owner_id as string, type: "writers", title: `${name} joined “${g.a.song.title}”`, href: `/writers/${id}` }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }
  if (action === "decline" && g.a.status === "invited") {
    await admin.from("writer_song_members").update({ status: "declined" }).eq("song_id", id).eq("user_id", g.user.id);
    return NextResponse.json({ ok: true });
  }
  if (action === "leave" && g.a.status === "active") {
    await admin.from("writer_song_members").update({ status: "left" }).eq("song_id", id).eq("user_id", g.user.id);
    await activity(id, g.user.id, "left the song");
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
}
