import { NextRequest, NextResponse } from "next/server";
import { linkOwner } from "@/lib/link/auth";
import { entitlement } from "@/lib/entitlements/server";
import { loadInsights } from "@/lib/insights/server";
import { pickPeriod, summaryCsv } from "@/lib/insights/stats";

export const dynamic = "force-dynamic";

// GET /api/insights/export?days=28: your Insights as a CSV file.
export async function GET(req: NextRequest) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const days = pickPeriod(req.nextUrl.searchParams.get("days"), await entitlement(gate.user.id, "insights_days"));
  const d = await loadInsights(gate.user.id, days);
  return new NextResponse(summaryCsv(d.summary), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="grid-insights-${days}d.csv"`, "cache-control": "no-store" } });
}
