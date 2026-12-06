import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { TEMPLATE_NAME } from "@/lib/writers/agreements";
import { activity, sha256 } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/agreements/:aid/sign { typedName, agree: true, hash }
// Signs the frozen text the writer was shown (its SHA-256 must match).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; aid: string }> }) {
  const { id, aid } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!UUID.test(aid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const typedName = String(b.typedName ?? "").trim().slice(0, 120);
  if (b.agree !== true) return NextResponse.json({ error: "Tick the box to confirm you agree." }, { status: 400 });
  if (typedName.length < 2) return NextResponse.json({ error: "Type your full name to sign." }, { status: 400 });
  const admin = createAdminClient();
  const { data: agr } = await admin.from("writer_agreements").select("*").eq("id", aid).eq("song_id", id).maybeSingle();
  if (!agr) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (agr.status !== "pending") return NextResponse.json({ error: agr.status === "signed" ? "Everyone has already signed this agreement." : "This agreement isn't open for signing." }, { status: 400 });
  if (!agr.body_text || sha256(agr.body_text) !== agr.body_hash || b.hash !== agr.body_hash) return NextResponse.json({ error: "The agreement has changed. Reload to read the latest version." }, { status: 409 });
  const { data: parties } = await admin.from("writer_agreement_parties").select("user_id").eq("agreement_id", aid);
  if (!(parties ?? []).some((p) => p.user_id === g.user.id)) return NextResponse.json({ error: "You're not a party to this agreement." }, { status: 403 });
  const { error } = await admin.from("writer_agreement_signatures").upsert({ agreement_id: aid, user_id: g.user.id, typed_name: typedName, body_hash: agr.body_hash, signed_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: "Couldn't save your signature." }, { status: 500 });
  const name = TEMPLATE_NAME[agr.template as "cowrite"];
  await activity(id, g.user.id, `signed ${name} v${agr.version}`);
  const { data: sigs } = await admin.from("writer_agreement_signatures").select("user_id, body_hash").eq("agreement_id", aid);
  const done = (parties ?? []).every((p) => (sigs ?? []).some((s) => s.user_id === p.user_id && s.body_hash === agr.body_hash));
  if (done) {
    await admin.from("writer_agreements").update({ status: "superseded" }).eq("song_id", id).eq("template", agr.template).eq("status", "signed");
    await admin.from("writer_agreements").update({ status: "signed", locked_at: new Date().toISOString() }).eq("id", aid).eq("status", "pending");
    await activity(id, null, `${name} v${agr.version} signed by everyone`);
    for (const p of parties ?? []) await notifyServer({ userId: p.user_id as string, type: "writers", title: `${name} signed for “${g.a.song.title}”`, body: agr.template === "cowrite" ? "Everyone signed. The Lead Writer can now publish the song on GRID Licensing." : "Everyone signed.", href: `/writers/${id}?tab=${agr.template === "cowrite" ? "license" : "agreements"}` }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, allSigned: done });
}
