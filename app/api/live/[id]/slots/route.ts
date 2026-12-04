import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID, currentUser, displayName } from "@/lib/live/server";

export const dynamic = "force-dynamic";

// GET /api/live/<id>/slots: the A&R feedback queue. Track links are shown to the host and
// to the artist who booked the slot only.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const { user } = await currentUser();
  const admin = createAdminClient();
  const [{ data: s }, { data: rows, error }] = await Promise.all([
    admin.from("live_streams").select("host_id, slot_count").eq("id", id).maybeSingle(),
    admin.from("session_purchases").select("id, buyer_id, track_title, track_url, slot_state, status, paid_at").eq("stream_id", id).eq("kind", "slot").in("status", ["paid", "earned", "refunding", "refunded"]).order("paid_at", { ascending: true }).limit(100),
  ]);
  if (error || !s) return NextResponse.json({ slots: [], taken: 0, total: 0, ready: false }, { headers: { "cache-control": "no-store" } });
  const live = (rows ?? []).filter((r) => r.slot_state !== "skipped" || r.status !== "refunded");
  const ids = [...new Set(live.map((r) => r.buyer_id))];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] as { id: string; full_name: string | null; username: string | null }[] };
  const name = new Map((people ?? []).map((p) => [p.id, displayName(p)]));
  const isHost = !!user && user.id === s.host_id;
  const order = { playing: 0, queued: 1, played: 2, skipped: 3 } as Record<string, number>;
  const slots = live
    .map((r) => ({ id: r.id, title: r.track_title, artist: name.get(r.buyer_id) ?? "GRID member", state: (r.slot_state ?? "queued") as "queued" | "playing" | "played" | "skipped", mine: !!user && r.buyer_id === user.id, url: isHost || (user && r.buyer_id === user.id) ? r.track_url : null, paidAt: r.paid_at }))
    .sort((a, b) => order[a.state] - order[b.state] || String(a.paidAt).localeCompare(String(b.paidAt)));
  const taken = (rows ?? []).filter((r) => r.status === "paid" || r.status === "earned").length;
  return NextResponse.json({ slots, taken, total: s.slot_count ?? 0, ready: true }, { headers: { "cache-control": "no-store" } });
}
