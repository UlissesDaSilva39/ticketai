import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { tooMany } from "@/lib/security/route-guard";
import { safeMessage } from "@/lib/security/api-error";

export async function POST(req: Request) {
  // Stops spam and guessing: 20 per hour per network address.
  const limited = await tooMany(req, "merch-enquire", 20, 60 * 60 * 1000);
  if (limited) return limited;
  try {
    const { merchId, artistId } = await req.json();

    if (!merchId || !artistId) {
      return NextResponse.json(
        { error: "Missing merchId or artistId" },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabase();

    // Optional: log the enquiry (requires an `merch_enquiries` table).
    // Fails silently if the table doesn't exist so the endpoint always
    // returns success to the buyer.
    try {
      await supabase.from("merch_enquiries").insert({
        merch_id: merchId,
        artist_id: artistId,
      });
    } catch {
      // ignore — logging is best-effort
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: safeMessage(e, "Unknown error", '/api/merch/enquire') },
      { status: 500 }
    );
  }
}