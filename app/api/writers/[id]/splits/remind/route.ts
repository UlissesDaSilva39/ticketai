import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { notifyServer } from "@/lib/notify-server";
import { currentSheet, people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { blockBetween } from "@/lib/privacy/blocks";
import { conversationFor, postMessage } from "@/lib/bookings/server";

// POST /api/writers/:id/splits/remind : nudge the writers who haven't signed yet (once an hour per song),
// with a notification and a message in their chat.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-remind:${id}`, 1, 60 * 60 * 1000).ok) return NextResponse.json({ error: "A reminder was sent in the last hour." }, { status: 429 });
  const cur = await currentSheet(id);
  if (!cur || cur.sheet.status !== "pending") return NextResponse.json({ error: "Nothing to sign." }, { status: 400 });
  const { data: sigs } = await createAdminClient().from("writer_split_signatures").select("user_id").eq("sheet_id", cur.sheet.id);
  const waiting = cur.shares.map((s) => s.user_id as string).filter((u) => u !== g.user.id && !(sigs ?? []).some((x) => x.user_id === u));
  const name = (await people([g.user.id])).get(g.user.id)?.name ?? "A co-writer";
  for (const u of waiting) await notifyServer({ userId: u, type: "writers", title: `Reminder: sign the split sheet for “${g.a.song.title}”`, body: `${name} is waiting for your signature.`, href: `/writers/${id}?tab=splits` }).catch(() => undefined);
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  for (const u of waiting) {
    if (await blockBetween(g.user.id, u).catch(() => false)) continue;
    await postMessage(await conversationFor(g.user.id, u), g.user.id, `Hi! Could you sign the split sheet for “${g.a.song.title}”? It only takes a minute: ${origin}/writers/${id}`).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, reminded: waiting.length });
}
