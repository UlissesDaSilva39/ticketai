import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { audit } from "@/lib/admin/audit";
import { isKind, TABLE } from "@/lib/rights/core";
import { UUID } from "@/lib/rights/server";

export const dynamic = "force-dynamic";

// POST /api/admin/rights/<kind>/<id> { action, note }
//   verify | reject                : decide a record that's waiting to be checked
//   uphold                         : resolve a dispute in this record's favour (the other record is not verified)
export async function POST(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { kind, id } = await params;
  if (!isKind(kind) || !UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { action, note } = await req.json().catch(() => ({}));
  const decision_note = typeof note === "string" ? note.trim().slice(0, 1000) || null : null;
  const admin = createAdminClient();
  const { data: a } = await admin.from(TABLE[kind]).select("id, owner_id, title, status, disputed, conflict_with").eq("id", id).maybeSingle();
  if (!a) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const tell = (userId: string, title: string, body: string, recId: string) => notifyServer({ userId, type: "messages", title, body, href: `/rights/${kind}/${recId}` }).catch(() => undefined);

  if (action === "verify" || action === "reject") {
    if (action === "reject" && !decision_note) return NextResponse.json({ error: "Say why, so the member can fix it." }, { status: 400 });
    const { error } = await admin.from(TABLE[kind]).update({ status: action === "verify" ? "verified" : "rejected", decision_note, last_actor: gate.user.id }).eq("id", id);
    if (error) {
      const m = error.message;
      const why = m.includes("RIGHTS_NO_EVIDENCE") ? "There's no evidence yet." : m.includes("RIGHTS_SPLITS") ? "The splits don't add up to 100%." : m.includes("RIGHTS_DISPUTED") ? "Resolve the dispute first." : "Couldn't save.";
      return NextResponse.json({ error: why }, { status: 409 });
    }
    await tell(a.owner_id, action === "verify" ? `“${a.title}” is verified` : `“${a.title}” wasn't verified`, decision_note ?? (action === "verify" ? "GRID checked your evidence and splits." : ""), id);
  } else if (action === "uphold") {
    if (!a.disputed) return NextResponse.json({ error: "This record isn't disputed." }, { status: 400 });
    const { data: others } = await admin.from(TABLE[kind]).select("id, owner_id, title").eq("conflict_with", id).neq("id", id);
    const losers = [...(others ?? []), ...(a.conflict_with && !(others ?? []).some((o) => o.id === a.conflict_with) ? [(await admin.from(TABLE[kind]).select("id, owner_id, title").eq("id", a.conflict_with).maybeSingle()).data].filter(Boolean) : [])] as { id: string; owner_id: string; title: string }[];
    for (const o of losers) {
      await admin.from(TABLE[kind]).update({ status: "rejected", disputed: false, decision_note: decision_note ?? "GRID upheld another claim for this code.", last_actor: gate.user.id }).eq("id", o.id);
      await tell(o.owner_id, `Dispute decided: “${o.title}”`, decision_note ?? "GRID upheld another claim for this code.", o.id);
    }
    await admin.from(TABLE[kind]).update({ disputed: false, status: a.status === "verified" ? "verified" : "draft", decision_note, last_actor: gate.user.id }).eq("id", id);
    await tell(a.owner_id, `Dispute decided: “${a.title}”`, "GRID upheld your claim. You can now send it to be verified.", id);
  } else return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  await audit(gate.user.id, `rights.${action}`, { type: kind, id }, { note: decision_note });
  return NextResponse.json({ ok: true });
}
