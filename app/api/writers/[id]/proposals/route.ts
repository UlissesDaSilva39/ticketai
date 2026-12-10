import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { applyIfReady, proposalById } from "@/lib/writers/room-server";
import { counterShares, pctText } from "@/lib/writers/room-core";

// POST /api/writers/:id/proposals { userId, action: "accept_counter" | "keep" }
// The writer who made the offer (or the Lead Writer) answers a co-writer's suggested %.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: m } = await admin.from("writer_song_members").select("*").eq("song_id", id).eq("user_id", String(b.userId ?? "")).maybeSingle();
  if (!m || m.status !== "invited" || m.counter_pct === null || m.counter_pct === undefined) return NextResponse.json({ error: "There's no suggestion to answer." }, { status: 400 });
  const p = await proposalById(m.proposal_id as string);
  if (!p || p.status !== "open") return NextResponse.json({ error: "This proposal is no longer open." }, { status: 400 });
  if (g.user.id !== p.created_by && !g.a.isOwner) return NextResponse.json({ error: "Only the writer who made the offer can answer." }, { status: 403 });
  const ppl = await people([g.user.id]);
  const me = ppl.get(g.user.id)?.name ?? "A co-writer";
  const offered = p.shares.find((s) => s.userId === m.user_id)?.pct ?? 0;

  if (b.action === "keep") {
    await admin.from("writer_song_members").update({ counter_pct: null, counter_note: null, counter_name: null, counter_at: null }).eq("song_id", id).eq("user_id", m.user_id);
    await notifyServer({ userId: m.user_id as string, type: "writers", title: `${me} kept the offer at ${pctText(offered)} for “${g.a.song.title}”`, body: "Accept or decline the invite.", href: `/writers/${id}` }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }
  if (b.action === "accept_counter") {
    const r = counterShares(p.shares, p.created_by ?? g.user.id, m.user_id as string, Number(m.counter_pct));
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
    await admin.from("writer_split_proposals").update({ shares: r.shares }).eq("id", p.id).eq("status", "open");
    // Their suggestion was signed when they sent it: agreeing to it lets them in at that %.
    await admin.from("writer_song_members").update({ status: "active", accepted_name: m.counter_name, accepted_at: new Date().toISOString(), counter_pct: null, counter_note: null, counter_name: null, counter_at: null }).eq("song_id", id).eq("user_id", m.user_id);
    await notifyServer({ userId: m.user_id as string, type: "writers", title: `${me} agreed to ${pctText(Number(m.counter_pct))} for “${g.a.song.title}”`, body: "You've joined the song.", href: `/writers/${id}` }).catch(() => undefined);
    const split = await applyIfReady(g.a.song, { ...p, shares: r.shares }).catch((e) => (console.error("[proposals]", e), "waiting" as const));
    return NextResponse.json({ ok: true, split });
  }
  return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
}
