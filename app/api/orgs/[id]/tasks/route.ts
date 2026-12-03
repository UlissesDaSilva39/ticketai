import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { checkTask } from "@/lib/orgs/crm";
import { isActiveMember, orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/tasks : add a task (members and up). The assignee is notified.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "edit");
  if ("res" in g) return g.res;
  const t = checkTask(await req.json().catch(() => ({})));
  if ("error" in t) return NextResponse.json({ error: t.error }, { status: 400 });
  if (!(await isActiveMember(g.m.org.id, t.row.assignee_id))) return NextResponse.json({ error: "Pick someone in the team." }, { status: 400 });
  const admin = createAdminClient();
  if (t.row.contact_id) {
    const { data: c } = await admin.from("org_contacts").select("id").eq("id", t.row.contact_id).eq("org_id", g.m.org.id).maybeSingle();
    if (!c) return NextResponse.json({ error: "That contact isn't in this organisation." }, { status: 400 });
  }
  const { data, error } = await admin.from("org_tasks").insert({ ...t.row, org_id: g.m.org.id, created_by: g.user.id, completed_at: t.row.status === "done" ? new Date().toISOString() : null }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Tasks aren't switched on yet." }, { status: 503 });
  await logOrg(g.m.org.id, g.user.id, "task.create", t.row.assignee_id, { title: t.row.title });
  if (t.row.assignee_id && t.row.assignee_id !== g.user.id) await notifyServer({ userId: t.row.assignee_id, type: "messages", title: `New task in ${g.m.org.name}`, body: t.row.title, href: `/workspace/${g.m.org.slug}/tasks` }).catch(() => undefined);
  return NextResponse.json({ id: data.id });
}
