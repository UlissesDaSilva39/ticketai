import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkOwner } from "@/lib/link/auth";

export const dynamic = "force-dynamic";

// DELETE /api/royalties/statements/<id>: remove one of your imported statements (and its lines).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const { error } = await createAdminClient().from("royalty_statements").delete().eq("id", id).eq("user_id", gate.user.id);
  if (error) return NextResponse.json({ error: "Couldn't remove it." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
