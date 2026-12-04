import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { safeMessage } from "@/lib/security/api-error";

export async function GET() {
  try {
    const supabase = await createServerSupabase();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { data: events, error } = await supabase
      .from("events")
      .select("*")
      .eq("organizer_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Campaign events error:", error);

      return NextResponse.json(
        { error: safeMessage(error, undefined, '/api/organizer/campaigns/events') },
        { status: 500 }
      );
    }

    return NextResponse.json({
      events: events || [],
    });
  } catch (error) {
    console.error("Campaign events exception:", error);

    return NextResponse.json(
      { error: "Failed to load events" },
      { status: 500 }
    );
  }
}
