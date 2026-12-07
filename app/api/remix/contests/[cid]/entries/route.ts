import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";
import { loadContest } from "@/lib/remix/contests";
import { phaseOf } from "@/lib/remix/contest-core";
import { signedIn } from "@/lib/remix/route-helpers";

// DELETE /api/remix/contests/:cid/entries?sid= : withdraw your own entry while the contest is open (to replace it).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  const sid = req.nextUrl.searchParams.get("sid") ?? "";
  if (!UUID.test(cid) || !UUID.test(sid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const c = await loadContest(cid);
  if (!c || phaseOf(c as { status: string; closes_at: string }, Date.now()) !== "open") return NextResponse.json({ error: "Entries can only be changed while the contest is open." }, { status: 409 });
  const admin = createAdminClient();
  const { data: s } = await admin.from("remix_submissions").select("id").eq("id", sid).eq("contest_id", cid).eq("remixer_id", u.id).eq("status", "pending").maybeSingle();
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await admin.from("remix_submissions").delete().eq("id", sid).eq("remixer_id", u.id).eq("status", "pending");
  return NextResponse.json({ ok: true });
}
