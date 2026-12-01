import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

const LEGACY_COOKIE = process.env.NEXT_PUBLIC_AUTH_COOKIE_NAME ?? "ticketai_session";

// Signs out properly: revokes the refresh token at Supabase (so a copied cookie
// can't be reused to get a new session), deletes every Supabase auth cookie,
// and tells the browser not to cache the response.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut().catch(() => {}); // default scope: ends the session on every device

  const res = NextResponse.json({ data: { ok: true } }, { headers: { "Cache-Control": "no-store" } });
  for (const c of req.cookies.getAll()) {
    if (c.name.startsWith("sb-") || c.name === LEGACY_COOKIE) res.cookies.set(c.name, "", { path: "/", maxAge: 0 });
  }
  return res;
}
