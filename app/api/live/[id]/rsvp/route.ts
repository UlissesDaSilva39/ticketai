import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID, currentUser } from "@/lib/live/server";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

async function state(id: string, userId: string | null) {
  const admin = createAdminClient();
  const [{ count, error }, mine] = await Promise.all([
    admin.from("live_rsvps").select("user_id", { count: "exact", head: true }).eq("stream_id", id),
    userId ? admin.from("live_rsvps").select("user_id").eq("stream_id", id).eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return { going: error ? 0 : count ?? 0, mine: !!mine.data, ready: !error };
}

// GET /api/live/<id>/rsvp: how many are going, and whether the viewer is.
export async function GET(_req: NextRequest, { params }: P) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const { user } = await currentUser();
  return NextResponse.json(await state(id, user?.id ?? null), { headers: { "cache-control": "no-store" } });
}

// POST /api/live/<id>/rsvp: "Remind me". DELETE takes it back.
export async function POST(_req: NextRequest, { params }: P) {
  const { id } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Log in to get a reminder." }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  if (!rateLimit(`live-rsvp:${user.id}`, 30, 60_000).ok) return NextResponse.json({ error: "Slow down a little 🙂" }, { status: 429 });
  const admin = createAdminClient();
  const { data: s } = await admin.from("live_streams").select("status, host_id").eq("id", id).maybeSingle();
  if (!s) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  if (s.status === "ended") return NextResponse.json({ error: "This session has ended." }, { status: 409 });
  if (s.host_id === user.id) return NextResponse.json({ error: "It's your session 🙂" }, { status: 400 });
  const { error } = await admin.from("live_rsvps").upsert({ stream_id: id, user_id: user.id }, { onConflict: "stream_id,user_id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Reminders are being switched on. Please try again soon." }, { status: 503 });
  return NextResponse.json(await state(id, user.id));
}

export async function DELETE(_req: NextRequest, { params }: P) {
  const { id } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  await createAdminClient().from("live_rsvps").delete().eq("stream_id", id).eq("user_id", user.id);
  return NextResponse.json(await state(id, user.id));
}
