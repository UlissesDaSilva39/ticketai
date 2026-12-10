import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { listChanges, scheduleChange, currentValue } from "@/lib/trust/terms";
import { SUBJECTS, earliestStart } from "@/lib/trust/terms-core";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const current: Record<string, number> = {};
  for (const s of SUBJECTS) {
    if (s.kind === "price") current[`${s.id}:${s.id === "pro_price" ? "pro" : "premium"}`] = await currentValue(s.id, s.id === "pro_price" ? "pro" : "premium");
    else for (const p of ["free", "pro", "premium"] as const) current[`${s.id}:${p}`] = await currentValue(s.id, p);
  }
  return NextResponse.json({ changes: await listChanges(), current, earliest: earliestStart().toISOString() });
}

// { subject, plan, newValue, effectiveAt, summary }: rejected if it starts sooner than 30 days.
export async function POST(req: NextRequest) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const body = await req.json().catch(() => ({}));
  const r = await scheduleChange(body ?? {}, gate.user.id);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json(r);
}
