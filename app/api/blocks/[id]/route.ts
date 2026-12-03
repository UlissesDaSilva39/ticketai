import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";

export const dynamic = "force-dynamic";

// DELETE /api/blocks/:userId: unblock. Connections and follows are not restored.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { error } = await createAdminClient().from("user_blocks").delete().eq("blocker_id", user.id).eq("blocked_id", id);
  if (error) return NextResponse.json({ error: "Couldn't unblock. Try again." }, { status: 500 });
  return NextResponse.json({ blocked: false });
}
