import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { tooMany } from "@/lib/security/route-guard";
import { safeMessage } from "@/lib/security/api-error";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  // Stops spam and guessing: 10 per hour per network address.
  const limited = await tooMany(request, "public-message", 10, 60 * 60 * 1000);
  if (limited) return limited;
  try {
    const { id } = await params;
    const body = await request.json();

    if (!body.name || !body.email || !body.message) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("user_messages")
      .insert({
        recipient_id: id,
        sender_name: body.name,
        sender_email: body.email,
        message: body.message,
      })
      .select("id")
      .single();

    if (error) {
      console.error("user message insert failed:", error);
      return NextResponse.json(
        { ok: false, error: safeMessage(error, undefined, '/api/users/[id]/message') },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      id: data.id,
      message: "Message received",
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: "Invalid payload" },
      { status: 400 }
    );
  }
}