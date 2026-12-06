import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { activity, currentSheet, sheetHash } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/splits/sign { sheetId, typedName, agree: true }
// Records the writer's signature against a fingerprint of exactly what they saw.
// When every writer on the sheet has signed, the sheet is locked and the song moves to "Splits agreed".
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const typedName = String(b.typedName ?? "").trim().slice(0, 120);
  if (b.agree !== true) return NextResponse.json({ error: "Tick the box to confirm you agree." }, { status: 400 });
  if (typedName.length < 2) return NextResponse.json({ error: "Type your full name to sign." }, { status: 400 });
  const cur = await currentSheet(id);
  if (!cur || cur.sheet.id !== b.sheetId) return NextResponse.json({ error: "The split sheet has changed. Reload to see the latest version." }, { status: 409 });
  if (cur.sheet.status !== "pending") return NextResponse.json({ error: "This split sheet is already signed by everyone." }, { status: 400 });
  if (!cur.shares.some((s) => s.user_id === g.user.id)) return NextResponse.json({ error: "You're not on this split sheet." }, { status: 403 });
  const hash = await sheetHash(g.a.song, cur.sheet, cur.shares);
  const admin = createAdminClient();
  const { error } = await admin.from("writer_split_signatures").upsert({ sheet_id: cur.sheet.id, user_id: g.user.id, typed_name: typedName, sheet_hash: hash, signed_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: "Couldn't save your signature." }, { status: 500 });
  await activity(id, g.user.id, `signed split sheet v${cur.sheet.version}`);

  const { data: sigs } = await admin.from("writer_split_signatures").select("user_id, sheet_hash").eq("sheet_id", cur.sheet.id);
  const done = cur.shares.every((s) => (sigs ?? []).some((x) => x.user_id === s.user_id && x.sheet_hash === hash));
  if (done) {
    const now = new Date().toISOString();
    await admin.from("writer_split_sheets").update({ status: "signed", locked_at: now }).eq("id", cur.sheet.id).eq("status", "pending");
    if (g.a.song.stage === "writing") await admin.from("writer_songs").update({ stage: "splits_agreed", updated_at: now }).eq("id", id);
    await activity(id, null, `Split sheet v${cur.sheet.version} signed by everyone and locked`);
    // A song on GRID Licensing keeps selling on its old split until the writers sign a
    // Co-Writing agreement for the new one: pause it so no sale is paid on the wrong split.
    const { data: wl } = await admin.from("writer_song_listings").select("listing_id, lead_id").eq("song_id", id).maybeSingle();
    if (wl) {
      await admin.from("licence_listings").update({ status: "paused" }).eq("id", wl.listing_id).eq("status", "active");
      await activity(id, null, "Licensing paused: sign a Co-Writing & Split Agreement for the new split, then the Lead Writer can put it back on sale");
      await notifyServer({ userId: wl.lead_id as string, type: "writers", title: `“${g.a.song.title}” paused on GRID Licensing`, body: "The split changed. Sign a new Co-Writing & Split Agreement, then put it back on sale.", href: `/writers/${id}?tab=license` }).catch(() => undefined);
    }
    for (const s of cur.shares) await notifyServer({ userId: s.user_id as string, type: "writers", title: `Splits agreed for “${g.a.song.title}”`, body: "Everyone signed. Download the split sheet to register the song with your society.", href: `/writers/${id}?tab=splits` }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, allSigned: done });
}
