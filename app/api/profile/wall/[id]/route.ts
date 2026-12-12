import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/profile/space-core";

// DELETE /api/profile/wall/:id : the wall's owner or the writer takes a post down (kept for reports, never shown again).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: w } = await admin.from("profile_wall").select("id, owner_id, author_id, removed_at").eq("id", id).maybeSingle();
  if (!w || w.removed_at) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (w.owner_id !== user.id && w.author_id !== user.id) return NextResponse.json({ error: "Only the wall's owner or the writer can remove this." }, { status: 403 });
  const { error } = await admin.from("profile_wall").update({ removed_at: new Date().toISOString(), removed_by: user.id }).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't remove it. Try again." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
