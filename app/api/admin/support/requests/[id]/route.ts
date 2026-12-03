import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { clean } from "@/lib/support/input";
import { sendSupportMail, supportInbox } from "@/lib/support/mail";

export const dynamic = "force-dynamic";

// PATCH /api/admin/support/requests/<id> { status?, reply? }  (admins only)
// A reply is emailed to the customer and the request is marked answered.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: r } = await admin.from("support_requests").select("id, ref, name, email, question").eq("id", id).maybeSingle();
  if (!r) return NextResponse.json({ error: "Request not found." }, { status: 404 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const reply = clean(b.reply, 8000);
  let emailed: boolean | undefined;
  if (reply) {
    if (reply.length < 2) return NextResponse.json({ error: "Write a reply first." }, { status: 400 });
    emailed = await sendSupportMail({
      to: r.email,
      replyTo: supportInbox() || undefined,
      subject: `Re: your GRID support request (${r.ref})`,
      text: `Hi ${r.name},\n\n${reply}\n\nGRID Support\n\n---\nYour message:\n${r.question}`,
    });
    Object.assign(patch, { reply, replied_at: new Date().toISOString(), replied_by: gate.user.id, status: "answered" });
  }
  if (["open", "answered", "closed"].includes(b.status)) patch.status = b.status;
  if (Object.keys(patch).length === 1) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  const { error } = await admin.from("support_requests").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  await audit(gate.user.id, "support_request.update", { type: "support_request", id }, { status: b.status ?? null, replied: !!b.reply, emailed });
  return NextResponse.json({ ok: true, emailed });
}
