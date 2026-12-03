import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// GET /api/assistant/member?u=username : who a booking message would go to (public info only).
export async function GET(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const u = (req.nextUrl.searchParams.get("u") ?? "").replace(/^@/, "");
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(u)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { data } = await createAdminClient().from("profiles").select("id, full_name, username, is_public").ilike("username", u).maybeSingle();
  if (!data || data.is_public === false || data.id === user.id) return NextResponse.json({ error: "No GRID member with that username." }, { status: 404 });
  return NextResponse.json({ id: data.id, name: data.full_name && !data.full_name.includes("@") ? data.full_name : data.username, username: data.username });
}
