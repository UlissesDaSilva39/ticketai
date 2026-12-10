import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { parseCaseRef } from "@/lib/problems/core";
import { act, caseView, type Action } from "@/lib/problems/server";

export const dynamic = "force-dynamic";
const ACTIONS: Action[] = ["message", "refund_full", "offer", "share_side", "accept_offer", "ask_grid", "close"];

// GET /api/problems/GRID-10234 -> the case for its buyer or seller
export async function GET(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const no = parseCaseRef((await params).ref);
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const v = no ? await caseView(no, user.id) : null;
  if (!v) return NextResponse.json({ error: "Case not found." }, { status: 404 });
  return NextResponse.json(v, { headers: { "cache-control": "no-store" } });
}

// POST /api/problems/GRID-10234 { action, body?, photos?, pence? }
export async function POST(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const no = parseCaseRef((await params).ref);
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!no) return NextResponse.json({ error: "Case not found." }, { status: 404 });
  if (!rateLimit(`problem-act:${user.id}`, 60, 10 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (!ACTIONS.includes(b.action)) return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const r = await act(no, user.id, b.action, b);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status });
}
