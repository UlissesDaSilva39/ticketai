import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { rateLimit } from "@/lib/rate-limit";
import { activity, people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { applyIfReady, proposalById } from "@/lib/writers/room-server";
import { counterShares, pctText } from "@/lib/writers/room-core";

// POST /api/writers/:id/respond { action: "accept" | "decline" | "leave" | "counter" }
//  - An invite with a proposed split is accepted by signing it: { typedName, agree: true }.
//  - "counter" suggests another %: { pct, note?, typedName, agree: true } (counts as accepting at that %).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id, { allowInvited: true });
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const action = b.action;
  if (g.a.isOwner) return NextResponse.json({ error: "You started this song." }, { status: 400 });
  const admin = createAdminClient();
  const { data: me } = await admin.from("writer_song_members").select("*").eq("song_id", id).eq("user_id", g.user.id).maybeSingle();
  const proposal = g.a.status === "invited" ? await proposalById((me?.proposal_id as string) ?? null).catch(() => null) : null;
  const open = proposal && proposal.status === "open" ? proposal : null;
  const typedName = String(b.typedName ?? "").trim().slice(0, 120);
  const name = (await people([g.user.id])).get(g.user.id)?.name ?? "A writer";
  const inviter = (me?.invited_by as string) || (g.a.song.owner_id as string);

  if (action === "accept" && g.a.status === "invited") {
    if (open) {
      if (b.agree !== true) return NextResponse.json({ error: "Tick the box to confirm you agree to the split." }, { status: 400 });
      if (typedName.length < 2) return NextResponse.json({ error: "Type your full name to sign." }, { status: 400 });
    }
    const now = new Date().toISOString();
    await admin.from("writer_song_members").update({ status: "active", ...(open ? { accepted_name: typedName, accepted_at: now, counter_pct: null, counter_note: null, counter_name: null, counter_at: null } : {}) }).eq("song_id", id).eq("user_id", g.user.id);
    await activity(id, g.user.id, "joined the song");
    await notifyServer({ userId: g.a.song.owner_id as string, type: "writers", title: `${name} joined “${g.a.song.title}”`, href: `/writers/${id}` }).catch(() => undefined);
    const applied = open ? await applyIfReady(g.a.song, open).catch(() => "waiting" as const) : null;
    return NextResponse.json({ ok: true, split: applied });
  }

  if (action === "counter" && g.a.status === "invited") {
    if (!open) return NextResponse.json({ error: "This invite has no proposed split to change." }, { status: 400 });
    if (!rateLimit(`writers-counter:${g.user.id}:${id}`, 5, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many suggestions. Try again later." }, { status: 429 });
    const want = Number(b.pct);
    const mine = open.shares.find((s) => s.userId === g.user.id);
    if (!mine) return NextResponse.json({ error: "You're not in this proposal." }, { status: 400 });
    if (!(want > 0) || want >= 100 || Math.round(want * 100) !== want * 100) return NextResponse.json({ error: "Pick a share between 0.01% and 99.99%." }, { status: 400 });
    if (Math.round(want * 100) === Math.round(mine.pct * 100)) return NextResponse.json({ error: "That's the share you were offered: accept it instead." }, { status: 400 });
    const check = open.created_by ? counterShares(open.shares, open.created_by, g.user.id, want) : { error: "This split can't be changed. Accept or decline it." };
    if ("error" in check) return NextResponse.json({ error: check.error }, { status: 400 });
    if (b.agree !== true) return NextResponse.json({ error: "Tick the box: if they agree, this is your signature." }, { status: 400 });
    if (typedName.length < 2) return NextResponse.json({ error: "Type your full name to sign." }, { status: 400 });
    const noteText = String(b.note ?? "").trim().slice(0, 300) || null;
    await admin.from("writer_song_members").update({ counter_pct: want, counter_note: noteText, counter_name: typedName, counter_at: new Date().toISOString() }).eq("song_id", id).eq("user_id", g.user.id);
    await notifyServer({ userId: open.created_by ?? inviter, type: "writers", title: `${name} suggests ${pctText(want)} for “${g.a.song.title}”`, body: `You offered ${pctText(mine.pct)}.${noteText ? ` “${noteText}”` : ""} Accept or keep your offer in the room.`, href: `/writers/${id}` }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }

  if (action === "decline" && g.a.status === "invited") {
    await admin.from("writer_song_members").update({ status: "declined" }).eq("song_id", id).eq("user_id", g.user.id);
    if (open) {
      await admin.from("writer_split_proposals").update({ status: "cancelled" }).eq("id", open.id).eq("status", "open");
      await notifyServer({ userId: open.created_by ?? inviter, type: "writers", title: `${name} declined to join “${g.a.song.title}”`, body: "The proposed split wasn't applied.", href: `/writers/${id}` }).catch(() => undefined);
    }
    return NextResponse.json({ ok: true });
  }
  if (action === "leave" && g.a.status === "active") {
    await admin.from("writer_song_members").update({ status: "left" }).eq("song_id", id).eq("user_id", g.user.id);
    await activity(id, g.user.id, "left the song");
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
}
