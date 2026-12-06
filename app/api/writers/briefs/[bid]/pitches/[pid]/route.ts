import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { loadBrief } from "@/lib/writers/brief-server";

// PATCH /api/writers/briefs/:bid/pitches/:pid { status: "shortlisted" | "declined" } : the poster responds.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ bid: string; pid: string }> }) {
  const { bid, pid } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await loadBrief(bid);
  if (!b || b.poster_id !== user.id || !UUID.test(pid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const status = (await req.json().catch(() => ({}))).status;
  if (status !== "shortlisted" && status !== "declined") return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
  const admin = createAdminClient();
  const { data: p } = await admin.from("writer_brief_pitches").select("id, pitcher_id, song_id").eq("id", pid).eq("brief_id", bid).maybeSingle();
  if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await admin.from("writer_brief_pitches").update({ status }).eq("id", pid);
  await notifyServer({ userId: p.pitcher_id as string, type: "writers", title: status === "shortlisted" ? `Your pitch was shortlisted for “${b.title}”` : `Update on your pitch for “${b.title}”`, body: status === "shortlisted" ? "The poster liked it. Keep an eye on your messages." : "The poster has gone with other songs this time.", href: `/writers/briefs/${bid}` }).catch(() => undefined);
  return NextResponse.json({ ok: true, pitcherId: p.pitcher_id });
}
