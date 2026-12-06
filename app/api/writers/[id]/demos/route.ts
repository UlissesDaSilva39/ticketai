import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { activity } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/demos { title, path } : save an uploaded demo (the path must be this writer's upload for this song).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const path = String(b.path ?? "");
  const title = String(b.title ?? "").trim().slice(0, 120) || "Demo";
  if (!new RegExp(`^${id}/${g.user.id}/[0-9a-f-]{36}\\.(mp3|wav|m4a|aac|ogg|flac)$`).test(path)) return NextResponse.json({ error: "Upload the file first." }, { status: 400 });
  const { error } = await createAdminClient().from("writer_song_demos").insert({ song_id: id, uploader_id: g.user.id, title, file_path: path });
  if (error) return NextResponse.json({ error: "Couldn't save the demo." }, { status: 500 });
  await activity(id, g.user.id, `uploaded ${title}`);
  return NextResponse.json({ ok: true });
}
