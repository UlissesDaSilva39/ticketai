import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { audit } from "@/lib/admin/audit";
import { parseCaseRef } from "@/lib/problems/core";
import { caseView, decide, teamMessage } from "@/lib/problems/server";
import { suggest } from "@/lib/problems/ai";

export const dynamic = "force-dynamic";

// GET /api/admin/problems/GRID-10234 -> the case for the GRID team
export async function GET(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const no = parseCaseRef((await params).ref);
  const v = no ? await caseView(no, gate.user.id, true) : null;
  if (!v) return NextResponse.json({ error: "Case not found." }, { status: 404 });
  return NextResponse.json(v, { headers: { "cache-control": "no-store" } });
}

// POST /api/admin/problems/GRID-10234 { action: "suggest" | "message" | "decide", ... }
export async function POST(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const no = parseCaseRef((await params).ref);
  if (!no) return NextResponse.json({ error: "Case not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  if (b.action === "suggest") {
    const v = await caseView(no, gate.user.id, true);
    if (!v) return NextResponse.json({ error: "Case not found." }, { status: 404 });
    const s = await suggest(v.c, v.events, v.buyerName, v.sellerName);
    return s ? NextResponse.json({ suggestion: s }) : NextResponse.json({ error: "No suggestion right now (AI not set up or unavailable)." }, { status: 503 });
  }
  if (b.action === "message") {
    const r = await teamMessage(no, gate.user.id, b.body);
    if (r.ok) await audit(gate.user.id, "problem_case.message", { type: "problem_case", id: String(no) });
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status });
  }
  if (b.action === "decide") {
    const r = await decide(no, gate.user.id, { outcome: b.outcome, pence: b.pence, reason: b.reason });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    await audit(gate.user.id, `problem_case.${String(b.outcome)}`, { type: "problem_case", id: String(no) }, { pence: r.case.outcome_pence, reason: r.case.outcome_note });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
