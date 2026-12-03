import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isKind, submitBlockers, TABLE } from "@/lib/rights/core";
import { currentUser, loadAsset } from "@/lib/rights/server";

export const dynamic = "force-dynamic";

// POST /api/rights/<kind>/<id>/submit : the owner sends the record to GRID to check.
export async function POST(_req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isKind(kind)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const d = await loadAsset(kind, id, user.id);
  if (!d || !d.owner) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const blockers = submitBlockers(d.asset, d.shares, d.evidence.length);
  if (blockers.length) return NextResponse.json({ error: blockers[0], blockers }, { status: 409 });
  const { error } = await createAdminClient().from(TABLE[kind]).update({ status: "pending", decision_note: null, last_actor: user.id }).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't submit." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
