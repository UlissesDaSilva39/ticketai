// Server-only: the signed-in member for GRID Link editor routes.
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function linkOwner() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "Please log in." }, { status: 401 }) } as const;
  return { user } as const;
}
