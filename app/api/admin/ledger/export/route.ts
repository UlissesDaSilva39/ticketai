import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ledgerCsv, monthRange } from "@/lib/ledger/catalog";
import { audit } from "@/lib/admin/audit";

export const dynamic = "force-dynamic";

// GET /api/admin/ledger/export?month=2026-12 : the month's ledger as CSV (admins only).
export async function GET(req: NextRequest) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const m = monthRange(req.nextUrl.searchParams.get("month") ?? undefined);
  const { data, error } = await createAdminClient().from("money_ledger").select("*").gte("occurred_at", m.start).lt("occurred_at", m.end).order("id").limit(100000);
  if (error) return NextResponse.json({ error: "The ledger isn't switched on yet." }, { status: 503 });
  await audit(gate.user.id, "ledger.export", { type: "ledger", id: m.key }, { rows: data?.length ?? 0 });
  return new NextResponse(ledgerCsv(data ?? []), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="grid-ledger-${m.key}.csv"`, "cache-control": "no-store" } });
}
