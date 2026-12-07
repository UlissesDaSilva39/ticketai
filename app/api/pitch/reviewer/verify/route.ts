import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/pitch/reviewer/verify : ask GRID to check your playlist / station is real (for the Verified badge).
export async function POST() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const { data: r } = await admin.from("reviewers").select("link_url, verified").eq("user_id", user.id).maybeSingle();
  if (!r) return NextResponse.json({ error: "Set up your reviewer profile first." }, { status: 400 });
  if (r.verified) return NextResponse.json({ ok: true, verified: true });
  if (!r.link_url) return NextResponse.json({ error: "Add your playlist, station or site link first, so we can check it." }, { status: 400 });
  await admin.from("reviewers").update({ verify_requested_at: new Date().toISOString() }).eq("user_id", user.id);
  return NextResponse.json({ ok: true });
}
