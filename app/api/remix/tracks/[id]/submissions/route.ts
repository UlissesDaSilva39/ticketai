import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { people } from "@/lib/writers/server";
import { hasStems, loadTrack } from "@/lib/remix/server";
import { openContestFor } from "@/lib/remix/contests";
import { MAX_ENTRIES } from "@/lib/remix/contest-core";
import { intOr, signedIn, text } from "@/lib/remix/route-helpers";

// POST /api/remix/tracks/:id/submissions { title, path, genre?, bpm? } : a remixer who has the stems sends a remix for approval.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`remix-submit:${u.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const t = await loadTrack(id);
  if (!t || t.status !== "open") return NextResponse.json({ error: "This track isn't open for remixes." }, { status: 404 });
  if (t.owner_id === u.id || !(await hasStems(id, u.id))) return NextResponse.json({ error: "Get the stems first." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const title = text(b.title, 160);
  const path = String(b.path ?? "");
  if (title.length < 2) return NextResponse.json({ error: "Give your remix a title." }, { status: 400 });
  if (!new RegExp(`^${id}/remix/${u.id}/[0-9a-f-]{36}\\.(mp3|wav|m4a|aac|ogg|flac)$`).test(path)) return NextResponse.json({ error: "Upload your remix first." }, { status: 400 });
  const admin = createAdminClient();
  // While a contest is open on this track, every remix sent is a contest entry.
  const contest = await openContestFor(id);
  if (contest) {
    const { data: mine } = await admin.from("remix_submissions").select("id").eq("contest_id", contest.id as string).eq("remixer_id", u.id).eq("status", "pending");
    if ((mine ?? []).length >= MAX_ENTRIES) return NextResponse.json({ error: `You can have ${MAX_ENTRIES} entries in this contest. Withdraw one to send a new version.` }, { status: 400 });
  } else {
    const { data: waiting } = await admin.from("remix_submissions").select("id").eq("track_id", id).eq("remixer_id", u.id).eq("status", "pending").is("contest_id", null);
    if ((waiting ?? []).length >= 3) return NextResponse.json({ error: "You have 3 remixes waiting for approval. Wait for an answer before sending more." }, { status: 400 });
  }
  const bpm = b.bpm === "" || b.bpm == null ? null : intOr(b.bpm, 30, 300);
  const { error } = await admin.from("remix_submissions").insert({
    track_id: id, remixer_id: u.id, title, genre: text(b.genre, 40) || null, bpm, file_path: path, status: "pending", created_at: new Date().toISOString(),
    ...(contest ? { contest_id: contest.id } : {}),
  });
  if (error) return NextResponse.json({ error: "Couldn't send your remix. Try again." }, { status: 500 });
  const who = (await people([u.id])).get(u.id)?.name ?? "A producer";
  await notifyServer(contest
    ? { userId: t.owner_id as string, type: "remix", title: `New entry in your ${t.title} remix contest`, body: `${who} entered "${title}".`, href: `/remix/contest/${contest.id}` }
    : { userId: t.owner_id as string, type: "remix", title: `${who} sent a remix of ${t.title}`, body: `"${title}" is waiting for your approval.`, href: `/remix/track/${id}` }).catch(() => undefined);
  return NextResponse.json({ ok: true, contestId: contest ? contest.id : null });
}
