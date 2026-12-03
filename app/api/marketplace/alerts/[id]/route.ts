import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// DELETE /api/marketplace/alerts/<id>: stop one of your alerts.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  await createAdminClient().from("marketplace_saved_searches").update({ active: false }).eq("id", id).eq("user_id", user.id);
  return NextResponse.json({ ok: true });
}
