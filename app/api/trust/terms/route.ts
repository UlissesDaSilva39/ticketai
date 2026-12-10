import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { noticesFor } from "@/lib/trust/terms";

export const dynamic = "force-dynamic";

// Price and fee changes that affect me: coming soon, or locked at my old terms.
export async function GET() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ notices: [] });
  return NextResponse.json({ notices: await noticesFor(user.id).catch(() => []) });
}
