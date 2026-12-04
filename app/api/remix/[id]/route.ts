import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { safeMessage } from "@/lib/security/api-error";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const next = body?.status;
    if (!["accepted","rejected","in_progress","released"].includes(next)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("remix_requests")
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: safeMessage(error, undefined, '/api/remix/[id]') }, { status: 500 });
    return NextResponse.json({ ok: true, request: data });
  } catch (e: any) {
    return NextResponse.json({ error: safeMessage(e, "server error", '/api/remix/[id]') }, { status: 500 });
  }
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("remix_requests")
      .select("*")
      .eq("id", id)
      .single();
    if (error) return NextResponse.json({ error: safeMessage(error, undefined, '/api/remix/[id]') }, { status: 404 });
    return NextResponse.json({ request: data });
  } catch (e: any) {
    return NextResponse.json({ error: safeMessage(e, "server error", '/api/remix/[id]') }, { status: 500 });
  }
}