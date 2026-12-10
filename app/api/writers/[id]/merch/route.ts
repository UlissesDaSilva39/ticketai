import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { notifyServer } from "@/lib/notify-server";
import { UUID } from "@/lib/privacy/blocks";
import { activity, people, writers } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// GET  /api/writers/:id/merch : my active merch listings I could link to this song.
// POST /api/writers/:id/merch { listingId, action: "link" | "unlink" | "share_on" | "share_off" }
// Only the seller of an item can link it or choose to share its profit by the signed split.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const admin = createAdminClient();
  const { data } = await admin.from("marketplace_listings").select("id, title, price_pence, cover_url").eq("seller_id", g.user.id).eq("kind", "merch").eq("status", "active").order("created_at", { ascending: false }).limit(50);
  return NextResponse.json({ items: (data ?? []).map((l) => ({ id: l.id, title: l.title, pricePence: l.price_pence, coverUrl: l.cover_url ?? null })) });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-merch:${g.user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const listingId = String(b.listingId ?? "");
  if (!UUID.test(listingId)) return NextResponse.json({ error: "Pick an item." }, { status: 400 });
  const admin = createAdminClient();
  const { data: l } = await admin.from("marketplace_listings").select("id, title, seller_id, kind").eq("id", listingId).maybeSingle();
  if (!l || l.kind !== "merch") return NextResponse.json({ error: "Item not found." }, { status: 404 });
  if (l.seller_id !== g.user.id) return NextResponse.json({ error: "Only the seller can change this item." }, { status: 403 });
  const now = new Date().toISOString();
  // Item names like “Lagos Nights” tee already have quotes: don't add a second pair.
  const item = /^[“"]/.test(String(l.title)) ? String(l.title) : `“${l.title}”`;
  const endShare = () => admin.from("writer_merch_shares").update({ ends_at: now }).eq("listing_id", listingId).eq("song_id", id).is("ends_at", null);

  switch (b.action) {
    case "link": {
      const { error } = await admin.from("writer_merch_links").upsert({ song_id: id, listing_id: listingId, linked_by: g.user.id }, { onConflict: "song_id,listing_id", ignoreDuplicates: true });
      if (error) return NextResponse.json({ error: "Couldn't link it." }, { status: 500 });
      await activity(id, g.user.id, `linked merch: ${l.title}`);
      return NextResponse.json({ ok: true });
    }
    case "unlink": {
      await endShare();
      await admin.from("writer_merch_links").delete().eq("song_id", id).eq("listing_id", listingId);
      await activity(id, g.user.id, `unlinked merch: ${l.title}`);
      return NextResponse.json({ ok: true });
    }
    case "share_on": {
      const { data: link } = await admin.from("writer_merch_links").select("listing_id").eq("song_id", id).eq("listing_id", listingId).maybeSingle();
      if (!link) return NextResponse.json({ error: "Link the item to this song first." }, { status: 400 });
      const { data: elsewhere } = await admin.from("writer_merch_shares").select("song_id").eq("listing_id", listingId).is("ends_at", null).maybeSingle();
      if (elsewhere) return NextResponse.json({ error: elsewhere.song_id === id ? "Already shared." : "This item's profit is already shared with another song." }, { status: 400 });
      const { error } = await admin.from("writer_merch_shares").insert({ song_id: id, listing_id: listingId, created_by: g.user.id, starts_at: now });
      if (error) return NextResponse.json({ error: "Couldn't turn sharing on." }, { status: 500 });
      await activity(id, g.user.id, `is sharing profit from ${item} by the split (sales from now on)`);
      const { activeIds } = await writers(id, g.a.song.owner_id as string);
      const name = (await people([g.user.id])).get(g.user.id)?.name ?? "A co-writer";
      for (const u of activeIds) if (u !== g.user.id) await notifyServer({ userId: u, type: "writers", title: `${name} is sharing ${item} sales with the writers of “${g.a.song.title}”`, body: "Each sale from now on is split by the signed split sheet.", href: `/writers/${id}` }).catch(() => undefined);
      return NextResponse.json({ ok: true });
    }
    case "share_off": {
      await endShare();
      await activity(id, g.user.id, `stopped sharing profit from ${item} (earlier sales stay shared)`);
      return NextResponse.json({ ok: true });
    }
  }
  return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
}
