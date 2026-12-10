import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { roomGuard } from "@/lib/writers/route-helpers";
import { activity } from "@/lib/writers/server";
import { teaserStatus } from "@/lib/create/server";

export const dynamic = "force-dynamic";

// GET: who has allowed short teasers (up to 30 seconds) of this song to be shared on social media.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const t = await teaserStatus(id);
  return NextResponse.json({ ...t, mine: t.allowed.includes(g.user.id), onSplit: t.writers.includes(g.user.id) });
}

// POST { allow: boolean } : a writer on the split allows (or stops allowing) teasers.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const t = await teaserStatus(id);
  if (!t.writers.includes(g.user.id)) return NextResponse.json({ error: "Only writers on the split sheet decide this." }, { status: 403 });
  const allow = (await req.json().catch(() => ({}))).allow === true;
  const admin = createAdminClient();
  if (allow) await admin.from("writer_teaser_consents").upsert({ song_id: id, user_id: g.user.id }, { onConflict: "song_id,user_id", ignoreDuplicates: true });
  else await admin.from("writer_teaser_consents").delete().eq("song_id", id).eq("user_id", g.user.id);
  await activity(id, g.user.id, allow ? "allowed 30-second teasers on social media" : "stopped allowing teasers on social media");
  return NextResponse.json({ ok: true, ...(await teaserStatus(id)) });
}
