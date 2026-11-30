import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function me() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

// GET: my blocked and booked days from today.
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data, error } = await createAdminClient().from("service_availability").select("day, status, order_id").eq("seller_id", user.id).gte("day", new Date().toISOString().slice(0, 10)).order("day").limit(400);
  if (error) return NextResponse.json({ days: [], setupPending: true });
  return NextResponse.json({ days: data ?? [] });
}

// POST { day, blocked: boolean }: block or free a day (booked days can't be changed here).
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { day, blocked } = await req.json().catch(() => ({}));
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < new Date().toISOString().slice(0, 10)) return NextResponse.json({ error: "Pick a date from today onwards." }, { status: 400 });
  const admin = createAdminClient();
  const { data: cur } = await admin.from("service_availability").select("status").eq("seller_id", user.id).eq("day", day).maybeSingle();
  if (cur?.status === "booked") return NextResponse.json({ error: "That day is booked by an order." }, { status: 409 });
  if (blocked) await admin.from("service_availability").upsert({ seller_id: user.id, day, status: "blocked" }, { onConflict: "seller_id,day" });
  else await admin.from("service_availability").delete().eq("seller_id", user.id).eq("day", day).eq("status", "blocked");
  return NextResponse.json({ ok: true });
}
