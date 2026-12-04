import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID, currentUser } from "@/lib/live/server";
import { earnPurchase, refundPurchase } from "@/lib/live/session-pay";

/** A paid priority question's purchase (if any) that is still waiting to be settled. */
async function paidPurchase(admin: ReturnType<typeof createAdminClient>, qid: string) {
  const { data } = await admin.from("session_purchases").select("id").eq("question_id", qid).eq("kind", "priority").eq("status", "paid").maybeSingle();
  return data?.id as string | undefined;
}

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string; qid: string }> };

async function load(id: string, qid: string) {
  if (!UUID.test(id) || !UUID.test(qid)) return null;
  const admin = createAdminClient();
  const { data: q } = await admin.from("live_questions").select("id, stream_id, user_id, hidden").eq("id", qid).eq("stream_id", id).maybeSingle();
  return q && !q.hidden ? { admin, q } : null;
}

// POST /api/live/<id>/questions/<qid>: vote a question up (or take the vote back).
export async function POST(_req: NextRequest, { params }: P) {
  const { id, qid } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Log in to vote." }, { status: 401 });
  if (!rateLimit(`live-vote:${user.id}`, 60, 60_000).ok) return NextResponse.json({ error: "Slow down a little 🙂" }, { status: 429 });
  const r = await load(id, qid);
  if (!r) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  const { admin, q } = r;
  if (q.user_id === user.id) return NextResponse.json({ error: "You can't vote for your own question." }, { status: 400 });

  const { error } = await admin.from("live_question_votes").insert({ question_id: qid, user_id: user.id });
  let voted = true;
  if (error) {
    if (error.code !== "23505") return NextResponse.json({ error: "Couldn't vote. Try again." }, { status: 500 });
    await admin.from("live_question_votes").delete().eq("question_id", qid).eq("user_id", user.id);
    voted = false;
  }
  // Recount from the votes table, so the number is always right.
  const { count } = await admin.from("live_question_votes").select("question_id", { count: "exact", head: true }).eq("question_id", qid);
  await admin.from("live_questions").update({ votes: count ?? 0 }).eq("id", qid);
  return NextResponse.json({ voted, votes: count ?? 0 });
}

// PATCH /api/live/<id>/questions/<qid> { answered: boolean } | { hidden: true }: host only.
export async function PATCH(req: NextRequest, { params }: P) {
  const { id, qid } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const r = await load(id, qid);
  if (!r) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  const { admin } = r;
  const { data: s } = await admin.from("live_streams").select("host_id").eq("id", id).maybeSingle();
  if (!s || s.host_id !== user.id) return NextResponse.json({ error: "Only the host can do that." }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  if (b.hidden === true) {
    await admin.from("live_questions").update({ hidden: true }).eq("id", qid);
    // Hiding a paid priority question gives the asker their money back.
    const pid = await paidPurchase(admin, qid).catch(() => undefined);
    if (pid) await refundPurchase(pid, "The host didn't take your priority question, so you've been refunded.");
    return NextResponse.json({ hidden: true, refunded: !!pid });
  }
  if (typeof b.answered === "boolean") {
    await admin.from("live_questions").update({ answered_at: b.answered ? new Date().toISOString() : null }).eq("id", qid);
    // Answering a paid priority question pays the host.
    if (b.answered) {
      const pid = await paidPurchase(admin, qid).catch(() => undefined);
      if (pid) await earnPurchase(pid);
    }
    return NextResponse.json({ answered: b.answered });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
