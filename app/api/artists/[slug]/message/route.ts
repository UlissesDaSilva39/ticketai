import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { notifyUser } from "@/lib/notifications";
import { tooMany } from "@/lib/security/route-guard";
import { safeMessage } from "@/lib/security/api-error";

type Params = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Params) {
  // Stops spam and guessing: 10 per hour per network address.
  const limited = await tooMany(request, "public-message", 10, 60 * 60 * 1000);
  if (limited) return limited;
  try {
    const { slug } = await params;
    const body = await request.json();

    if (!body.name || !body.email || !body.message) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("artist_messages")
      .insert({
        artist_slug: slug,
        name: body.name,
        email: body.email,
        message: body.message,
      })
      .select("id")
      .single();

    if (error) {
      console.error("message insert failed:", error);
      return NextResponse.json(
        { ok: false, error: safeMessage(error, undefined, '/api/artists/[slug]/message') },
        { status: 500 }
      );
    }

    const { data: artist } = await supabase
      .from("artists")
      .select("owner_id, name")
      .eq("slug", slug)
      .maybeSingle();

    if (artist?.owner_id) {
      await notifyUser(supabase, {
        userId: artist.owner_id,
        type: "message",
        title: "New message for " + artist.name,
        body: body.name + ": " + (body.message ?? "").slice(0, 80),
        href: "/artist/" + slug + "/inbox",
      });
    }

    return NextResponse.json({
      ok: true,
      id: data.id,
      message: "Message received",
    });
  } catch (err) {
    console.error("message route error:", err);
    return NextResponse.json(
      { ok: false, error: "Invalid payload" },
      { status: 400 }
    );
  }
}
