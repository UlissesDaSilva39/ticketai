import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { people, writers } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/share { text? } : post "Writing a new song" to the member's feed.
// Shares only the title and co-writers' names; lyrics and demos stay private.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-share:${g.user.id}`, 5, 60 * 60 * 1000).ok) return NextResponse.json({ error: "You've shared a lot recently. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const { activeIds } = await writers(id, g.a.song.owner_id as string);
  const ppl = await people(activeIds.filter((x) => x !== g.user.id));
  const names = [...ppl.values()].map((p) => (p.username ? `@${p.username}` : p.name));
  const extra = String(b.text ?? "").trim().slice(0, 500);
  const body = [`✍️ Writing a new song: “${g.a.song.title}”${names.length ? ` with ${names.join(", ")}` : ""}.`, extra, "Made in the GRID Writers Room."].filter(Boolean).join("\n\n");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("posts").insert({ author_id: g.user.id, author_type: "user", body }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Couldn't share right now." }, { status: 500 });
  return NextResponse.json({ ok: true, postId: data.id });
}
