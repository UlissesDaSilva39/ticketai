import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { SUPPORT_TZ } from "@/lib/support/schedule";
import { loadOpenSlots } from "@/lib/support/slots-server";

export const dynamic = "force-dynamic";

// GET /api/support/slots: open times, plus the signed-in member's name and
// email so the booking form is pre-filled.
export async function GET() {
  try {
    const { slots } = await loadOpenSlots();
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    let me: { name: string; email: string } | null = null;
    if (user) {
      const { data: p } = await supabase.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle();
      me = { name: (p?.full_name && !p.full_name.includes("@") ? p.full_name : p?.username) || "", email: user.email ?? "" };
    }
    return NextResponse.json({ slots, tz: SUPPORT_TZ, me });
  } catch (e) {
    console.error("[support-slots]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Booking isn't available right now. Please choose “Talk to a person” instead." }, { status: 503 });
  }
}
