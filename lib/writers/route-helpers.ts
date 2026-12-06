// Server-only: shared bits for the /api/writers/:id/* routes.
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { UUID } from "@/lib/privacy/blocks";
import { access, canWork, type Access } from "./server";

/** Signed-in member who can work in this room, or an error response. */
export async function roomGuard(id: string, opts: { allowInvited?: boolean } = {}): Promise<{ user: { id: string }; a: Access } | NextResponse> {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const a = await access(id, user.id);
  if (!a || (!opts.allowInvited && !canWork(a))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return { user: { id: user.id }, a };
}
