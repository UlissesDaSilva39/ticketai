import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// POST /api/services/reviews/<id> { reply }: the seller answers a review once (shown publicly).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { reply } = await req.json().catch(() => ({}));
  const text = typeof reply === "string" ? reply.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 1000) : "";
  if (text.length < 2) return NextResponse.json({ error: "Write a reply." }, { status: 400 });
  const { data } = await createAdminClient().from("service_reviews").update({ reply: text }).eq("id", id).eq("seller_id", user.id).is("reply", null).select("id").maybeSingle();
  if (!data) return NextResponse.json({ error: "You can reply once to reviews of your services." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
