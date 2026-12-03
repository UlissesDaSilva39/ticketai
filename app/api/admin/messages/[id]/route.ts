import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";

export const dynamic = "force-dynamic";

// POST /api/admin/messages/<id> { status: "new" | "replied" | "closed" }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const { status } = await req.json().catch(() => ({}));
  if (!["new", "replied", "closed"].includes(status)) return NextResponse.json({ error: "Bad status" }, { status: 400 });
  const { error } = await createAdminClient().from("contact_messages").update({ status }).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't update." }, { status: 500 });
  await audit(gate.user.id, "contact_message.update", { type: "contact_message", id }, { status });
  return NextResponse.json({ ok: true });
}
