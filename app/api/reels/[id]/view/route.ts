import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { recordView } from "@/lib/reels/server";
import { VIEWER_KEY } from "@/lib/reels/core";

export const dynamic = "force-dynamic";

const COOKIE = "grid_rv";

// POST /api/reels/[id]/view : counts a view once per person (or browser) per reel per day.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  const fromCookie = req.cookies.get(COOKIE)?.value;
  const anon = fromCookie && VIEWER_KEY.test(fromCookie) ? fromCookie : crypto.randomUUID();
  const key = user?.id ?? `v-${anon}`.slice(0, 80);
  if (!rateLimit(`reel-view:${user?.id ?? clientIp(req.headers)}`, 300, 10 * 60 * 1000).ok) return NextResponse.json({ ok: false }, { status: 429 });
  const views = await recordView(id, key);
  const res = NextResponse.json({ ok: views !== null, views });
  if (!user && fromCookie !== anon) res.cookies.set(COOKIE, anon, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
  return res;
}
