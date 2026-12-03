import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkTask, TASK_STATUS, UUID } from "@/lib/orgs/crm";
import { can } from "@/lib/orgs/core";
import { isActiveMember, orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// PATCH /api/orgs/<id>/tasks/<tid> : { status } to move it, or the full task to edit it (members and up).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; tid: string }> }) {
  const { id, tid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(tid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: cur } = await admin.from("org_tasks").select("id, title, status").eq("id", tid).eq("org_id", g.m.org.id).maybeSingle();
  if (!cur) return NextResponse.json({ error: "Not found." }, { status: 404 });
  let patch: Record<string, unknown>;
  if (Object.keys(b).length === 1 && "status" in b) {
    if (!TASK_STATUS.some((s) => s.id === b.status)) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
    patch = { status: b.status };
  } else {
    const t = checkTask(b);
    if ("error" in t) return NextResponse.json({ error: t.error }, { status: 400 });
    if (!(await isActiveMember(g.m.org.id, t.row.assignee_id))) return NextResponse.json({ error: "Pick someone in the team." }, { status: 400 });
    patch = t.row;
  }
  if (patch.status && patch.status !== cur.status) patch.completed_at = patch.status === "done" ? new Date().toISOString() : null;
  const { error } = await admin.from("org_tasks").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", tid);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  if (patch.status === "done" && cur.status !== "done") await logOrg(g.m.org.id, g.user.id, "task.done", null, { title: cur.title });
  return NextResponse.json({ ok: true });
}

// DELETE /api/orgs/<id>/tasks/<tid> : remove a task (its creator, or admins and owners).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; tid: string }> }) {
  const { id, tid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(tid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const admin = createAdminClient();
  const { data: cur } = await admin.from("org_tasks").select("created_by").eq("id", tid).eq("org_id", g.m.org.id).maybeSingle();
  if (!cur) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (cur.created_by !== g.user.id && !can(g.m.role, "manage_team")) return NextResponse.json({ error: "Only the person who added it, or an admin, can delete it." }, { status: 403 });
  await admin.from("org_tasks").delete().eq("id", tid);
  return NextResponse.json({ ok: true });
}
