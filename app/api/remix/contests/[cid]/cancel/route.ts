import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { UUID } from "@/lib/privacy/blocks";
import { loadContest } from "@/lib/remix/contests";
import { signedIn } from "@/lib/remix/route-helpers";

// POST /api/remix/contests/:cid/cancel (host): only while nobody has entered. A paid prize is refunded in full.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(cid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const c = await loadContest(cid);
  if (!c || c.host_id !== u.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (c.status !== "live" && c.status !== "pending_payment") return NextResponse.json({ error: "This contest can't be cancelled." }, { status: 409 });
  const admin = createAdminClient();
  const { data: entries } = await admin.from("remix_submissions").select("id").eq("contest_id", cid).limit(1);
  if (entries?.length) return NextResponse.json({ error: "People have entered, so the contest can't be cancelled. Pick your winners when it closes." }, { status: 409 });
  const { data: claimed } = await admin.from("remix_contests").update({ status: "cancelled" }).eq("id", cid).eq("status", c.status as string).select("id, stripe_payment_intent, paid_at").maybeSingle();
  if (!claimed) return NextResponse.json({ error: "This contest can't be cancelled." }, { status: 409 });
  if (claimed.paid_at && claimed.stripe_payment_intent) {
    try {
      await stripe.refunds.create({ payment_intent: claimed.stripe_payment_intent as string, metadata: { type: "remix_contest", contest_id: cid } });
      await admin.from("remix_contests").update({ refunded_at: new Date().toISOString() }).eq("id", cid);
    } catch (e) {
      console.error("[remix/cancel] refund", e instanceof Error ? e.message : e);
      return NextResponse.json({ ok: true, refunded: false, note: "The contest is cancelled. Your refund is being processed; contact support if it hasn't arrived in 5 days." });
    }
    return NextResponse.json({ ok: true, refunded: true });
  }
  return NextResponse.json({ ok: true, refunded: false });
}
