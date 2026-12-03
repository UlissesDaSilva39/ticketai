import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { isKind, TABLE } from "@/lib/rights/core";
import { currentUser } from "@/lib/rights/server";
import { checkFields, flagConflicts, saveShares } from "@/lib/rights/write";

export const dynamic = "force-dynamic";

// POST /api/rights { kind: "work" | "recording", ...fields, shares: [...] } : register a song or a recording.
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!(await rateLimitShared(`rights:${user.id}`, 60, 24 * 60 * 60 * 1000)).ok) return NextResponse.json({ error: "That's a lot of registrations for one day. Try again tomorrow." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const kind = b.kind;
  if (!isKind(kind)) return NextResponse.json({ error: "Choose a song or a recording." }, { status: 400 });
  const f = checkFields(kind, b);
  if ("error" in f) return NextResponse.json({ error: f.error }, { status: 400 });
  const admin = createAdminClient();
  const row: Record<string, unknown> = { ...f.row };
  // A recording can only be linked to one of your own songs.
  if (kind === "recording" && row.work_id) {
    const { data: w } = await admin.from("rights_works").select("owner_id").eq("id", row.work_id as string).maybeSingle();
    if (!w || w.owner_id !== user.id) row.work_id = null;
  }
  const { data, error } = await admin.from(TABLE[kind]).insert({ ...row, owner_id: user.id, status: "draft", disputed: false, last_actor: user.id }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Rights aren't switched on yet." }, { status: 503 });
  const s = await saveShares(kind, data.id, b.shares, user.id);
  if ("error" in s) {
    // Keep the record as a draft so nothing typed is lost; the member fixes the splits on its page.
    return NextResponse.json({ id: data.id, kind, warning: s.error });
  }
  const code = (kind === "work" ? row.iswc : row.isrc) as string | null;
  const disputed = await flagConflicts(kind, data.id, user.id, code);
  return NextResponse.json({ id: data.id, kind, disputed });
}
