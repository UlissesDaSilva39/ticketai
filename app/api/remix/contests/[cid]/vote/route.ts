import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID, hiddenUserIds } from "@/lib/privacy/blocks";
import { loadContest } from "@/lib/remix/contests";
import { NEW_ACCOUNT_HOURS, phaseOf } from "@/lib/remix/contest-core";
import { signedIn } from "@/lib/remix/route-helpers";

// POST /api/remix/contests/:cid/vote { submissionId } : vote for an entry (again to take the vote back).
// One vote per member per entry; not for your own entry; brand-new accounts and blocked members can't vote.
export async function POST(req: NextRequest, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!rateLimit(`remix-vote:${u.id}`, 120, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many votes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const sid = String(b.submissionId ?? "");
  if (!UUID.test(cid) || !UUID.test(sid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const c = await loadContest(cid);
  if (!c || phaseOf(c as { status: string; closes_at: string }, Date.now()) !== "open") return NextResponse.json({ error: "Voting is closed." }, { status: 409 });
  if (!c.fan_vote) return NextResponse.json({ error: "This contest has no fan vote." }, { status: 409 });
  const admin = createAdminClient();
  const { data: s } = await admin.from("remix_submissions").select("id, remixer_id, status").eq("id", sid).eq("contest_id", cid).maybeSingle();
  if (!s || s.status !== "pending") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (s.remixer_id === u.id) return NextResponse.json({ error: "You can't vote for your own entry." }, { status: 400 });
  if (c.host_id === u.id) return NextResponse.json({ error: "Hosts pick the winner instead of voting." }, { status: 400 });
  const hidden = await hiddenUserIds(u.id);
  if (hidden.includes(s.remixer_id as string) || hidden.includes(c.host_id as string)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { data: prof } = await admin.from("profiles").select("created_at").eq("id", u.id).maybeSingle();
  if (prof?.created_at && Date.now() - Date.parse(prof.created_at as string) < NEW_ACCOUNT_HOURS * 36e5) {
    return NextResponse.json({ error: `New accounts can vote after ${NEW_ACCOUNT_HOURS} hours.` }, { status: 403 });
  }
  const { data: had } = await admin.from("remix_contest_votes").select("submission_id").eq("submission_id", sid).eq("voter_id", u.id).maybeSingle();
  if (had) {
    await admin.from("remix_contest_votes").delete().eq("submission_id", sid).eq("voter_id", u.id);
    return NextResponse.json({ voted: false });
  }
  const { error } = await admin.from("remix_contest_votes").insert({ contest_id: cid, submission_id: sid, voter_id: u.id, created_at: new Date().toISOString() });
  if (error && !/duplicate|23505/.test(`${error.code} ${error.message}`)) return NextResponse.json({ error: "Couldn't save your vote." }, { status: 500 });
  return NextResponse.json({ voted: true });
}
