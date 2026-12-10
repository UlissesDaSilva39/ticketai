import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { validBirthday } from "@/lib/messages/celebrate";
import { getBirthday, setBirthday } from "@/lib/messages/moments-server";

export const dynamic = "force-dynamic";

async function me() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  return user;
}

// GET /api/profile/birthday : your birthday (day and month) and whether people you know can see it.
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await getBirthday(user.id), { headers: { "cache-control": "no-store" } });
}

// PUT /api/profile/birthday { month, day, visible } or { remove: true }
export async function PUT(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`birthday:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  try {
    if (b.remove === true) { await setBirthday(user.id, null); return NextResponse.json({ ok: true }); }
    const month = Number(b.month), day = Number(b.day);
    if (!validBirthday(month, day)) return NextResponse.json({ error: "Choose a real day and month." }, { status: 400 });
    await setBirthday(user.id, { month, day, visible: b.visible !== false });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Birthdays are being set up. Try again soon." }, { status: 503 });
  }
}
