import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { safeMessage } from "@/lib/security/api-error";

export async function POST(req: NextRequest) {
  try {
    const { eventId, rating, comment } = await req.json();
    if (!eventId || typeof rating !== "number" || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "eventId and rating (1-5) required" }, { status: 400 });
    }

    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

    const { data: interest } = await supabase
      .from("event_interest")
      .select("id")
      .eq("user_id", user.id)
      .eq("event_id", eventId)
      .maybeSingle();

    if (!interest) {
      return NextResponse.json({ error: "Mark going or interested first" }, { status: 403 });
    }

    const { data, error } = await supabase
      .from("event_reviews")
      .upsert(
        {
          event_id: eventId,
          user_id: user.id,
          rating,
          comment: comment || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "event_id,user_id" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: safeMessage(error, undefined, '/api/reviews/submit') }, { status: 500 });
    }
    return NextResponse.json({ review: data });
  } catch (err) {
    const message = safeMessage(err, "Failed", '/api/reviews/submit');
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
