import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { getPlanCard, setRenewal, cancelWithRefund } from "@/lib/trust/billing";

export const dynamic = "force-dynamic";

async function me() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

// "Your plan" card: price, renewal date, price lock, refund window.
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ card: await getPlanCard(user.id) });
}

// { action: "dont_renew" | "renew" | "refund" }. One click, no retention steps.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`trust-plan:${user.id}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const { action } = await req.json().catch(() => ({}));
  const r =
    action === "dont_renew" ? await setRenewal(user.id, false) : action === "renew" ? await setRenewal(user.id, true) : action === "refund" ? await cancelWithRefund(user.id) : { error: "Unknown action" };
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ...r, card: await getPlanCard(user.id) });
}
