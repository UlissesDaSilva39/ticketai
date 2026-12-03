import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { contactsCsv } from "@/lib/orgs/crm";
import { orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// GET /api/orgs/<id>/contacts/export : all contacts as CSV (admins and owners; logged).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "manage_team");
  if ("res" in g) return g.res;
  const { data } = await createAdminClient().from("org_contacts").select("*").eq("org_id", g.m.org.id).order("name").limit(5000);
  await logOrg(g.m.org.id, g.user.id, "contact.export", null, { rows: data?.length ?? 0 });
  return new NextResponse(contactsCsv(data ?? []), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${g.m.org.slug}-contacts.csv"`, "cache-control": "no-store" } });
}
