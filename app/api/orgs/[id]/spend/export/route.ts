import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";
import { SPEND_COLS, names, type SpendRow } from "@/lib/orgs/admin-server";
import { spendCsv } from "@/lib/orgs/spend";

export const dynamic = "force-dynamic";

// GET /api/orgs/<id>/spend/export : admins download every spend decision as a spreadsheet (CSV).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "manage_team");
  if ("res" in g) return g.res;
  const { data } = await createAdminClient().from("org_spend_requests").select(SPEND_COLS).eq("org_id", g.m.org.id).order("created_at", { ascending: false }).limit(5000);
  const rows = (data ?? []) as SpendRow[];
  const who = await names(rows.flatMap((r) => [r.requester_id ?? "", r.decided_by ?? ""]));
  const csv = spendCsv(rows.map((r) => ({ ...r, requester: who.get(r.requester_id ?? "") ?? "", decided_by: who.get(r.decided_by ?? "") ?? "" })));
  await logOrg(g.m.org.id, g.user.id, "spend.export");
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${g.m.org.slug}-spending.csv"`, "Cache-Control": "no-store" } });
}
