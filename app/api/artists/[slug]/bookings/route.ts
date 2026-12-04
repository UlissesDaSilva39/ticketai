import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { notifyUser } from "@/lib/notifications";
import { tooMany } from "@/lib/security/route-guard";
import { safeMessage } from "@/lib/security/api-error";

type Params = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Params) {
  // Stops spam and guessing: 10 per hour per network address.
  const limited = await tooMany(request, "booking-request", 10, 60 * 60 * 1000);
  if (limited) return limited;
  try {
    const { slug } = await params;
    const body = await request.json();

    if (!body.date || !body.name || !body.email) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("booking_requests")
      .insert({
        artist_slug: slug,
        date: body.date,
        name: body.name,
        email: body.email,
        venue: body.venue ?? null,
        message: body.message ?? null,
      })
      .select("id")
      .single();

    if (error) {
      console.error("booking insert failed:", error);
      return NextResponse.json(
        { ok: false, error: safeMessage(error, undefined, '/api/artists/[slug]/bookings') },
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
        type: "booking",
        title: "New booking request for " + artist.name,
        body: body.name + (body.venue ? " · " + body.venue : ""),
        href: "/artist/" + slug + "/inbox",
      });
    }

    return NextResponse.json({
      ok: true,
      id: data.id,
      message: "Booking request received",
    });
  } catch (err) {
    console.error("booking route error:", err);
    return NextResponse.json(
      { ok: false, error: "Invalid payload" },
      { status: 400 }
    );
  }
}
