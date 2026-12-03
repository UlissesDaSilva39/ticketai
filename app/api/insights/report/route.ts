import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkOwner } from "@/lib/link/auth";
import { getEntitlements } from "@/lib/entitlements/server";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { aiEnabled } from "@/lib/support/claude";
import { loadInsights } from "@/lib/insights/server";
import { pickPeriod } from "@/lib/insights/stats";
import { writeReport } from "@/lib/insights/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

// POST /api/insights/report { days }: writes an AI report on your Insights (Pro).
export async function POST(req: NextRequest) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const ent = await getEntitlements(gate.user.id);
  if (!ent.features.insights_ai_report) return NextResponse.json({ error: "AI reports are part of GRID Pro." }, { status: 403 });
  if (!aiEnabled()) return NextResponse.json({ error: "AI reports aren't available right now." }, { status: 503 });
  if (!(await rateLimitShared(`insights-report:${gate.user.id}`, 3, 24 * 60 * 60 * 1000)).ok) return NextResponse.json({ error: "You can write 3 reports a day. Try again tomorrow." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const days = pickPeriod(b.days, ent.features.insights_days);
  try {
    const content = await writeReport(await loadInsights(gate.user.id, days));
    if (!content) return NextResponse.json({ error: "Couldn't write a report this time. Please try again." }, { status: 502 });
    await createAdminClient().from("insights_reports").insert({ user_id: gate.user.id, period_days: days, content });
    return NextResponse.json({ ok: true, report: content });
  } catch (e) {
    console.error("[insights-report]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Couldn't write a report this time. Please try again." }, { status: 502 });
  }
}
