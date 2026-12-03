import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isKind, TABLE } from "@/lib/rights/core";
import { currentUser, loadAsset } from "@/lib/rights/server";
import { checkFields, flagConflicts, saveShares } from "@/lib/rights/write";

export const dynamic = "force-dynamic";

// PUT /api/rights/<kind>/<id> { ...fields, shares } : the owner edits a draft (or a record GRID didn't verify).
export async function PUT(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isKind(kind)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const d = await loadAsset(kind, id, user.id);
  if (!d || !d.owner) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!["draft", "rejected"].includes(d.asset.status)) return NextResponse.json({ error: "This can't be edited while GRID is checking it or after it's verified. Contact us to change a verified record." }, { status: 409 });
  const b = await req.json().catch(() => ({}));
  const f = checkFields(kind, b);
  if ("error" in f) return NextResponse.json({ error: f.error }, { status: 400 });
  const s = await saveShares(kind, id, b.shares, user.id);
  if ("error" in s) return NextResponse.json({ error: s.error }, { status: 400 });
  const { error } = await createAdminClient().from(TABLE[kind]).update({ ...f.row, status: "draft", last_actor: user.id }).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  const code = kind === "work" ? (f.row as { iswc: string | null }).iswc : (f.row as { isrc: string | null }).isrc;
  if (!d.asset.disputed) await flagConflicts(kind, id, user.id, code);
  return NextResponse.json({ ok: true });
}
