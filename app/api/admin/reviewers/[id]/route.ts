import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { audit } from "@/lib/admin/audit";
import { notifyServer } from "@/lib/notify-server";
import { UUID } from "@/lib/privacy/blocks";

// POST /api/admin/reviewers/:id { action: "verify" | "unverify" | "pause" } (admins only)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { action } = await req.json().catch(() => ({}));
  const patch = action === "verify" ? { verified: true, verify_requested_at: null } : action === "unverify" ? { verified: false, verify_requested_at: null } : action === "pause" ? { active: false } : null;
  if (!patch) return NextResponse.json({ error: "Choose verify, unverify or pause." }, { status: 400 });
  const { data, error } = await createAdminClient().from("reviewers").update({ ...patch, updated_at: new Date().toISOString() }).eq("user_id", id).select("user_id").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Reviewer not found." }, { status: 404 });
  await audit(gate.user.id, `reviewer.${action}`, { type: "reviewer", id });
  if (action === "verify") await notifyServer({ userId: id, type: "messages", title: "You're verified on GRID", body: "Your reviewer profile now shows the Verified badge.", href: "/promote?tab=review" }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
