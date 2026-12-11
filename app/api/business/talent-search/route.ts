import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { rateLimit } from "@/lib/rate-limit";
import { briefChips, cleanBrief, rankTalent, type Brief } from "@/lib/bookings/core";
import { candidates, readBrief } from "@/lib/bookings/talent";

export const dynamic = "force-dynamic";

// POST /api/business/talent-search { q, brief?, orgId? }
// Reads a plain-words request (AI, with a simple fallback) and returns real GRID artists who fit,
// each with the facts behind the match. Sending `brief` (after removing chips) skips the reading.
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Log in to search with AI." }, { status: 401 });
  if (!rateLimit(`talent:${user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "That's a lot of searches. Try again in a few minutes." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const q = typeof b.q === "string" ? b.q.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  if (q.length < 3 && !b.brief) return NextResponse.json({ error: "Say what you're looking for, e.g. “techno DJ, Sat 14 March, Manchester, up to £400”." }, { status: 400 });
  const read = b.brief && typeof b.brief === "object" ? { brief: cleanBrief(b.brief as Partial<Brief>), ai: false } : await readBrief(q);
  const list = rankTalent(await candidates(user.id, read.brief), read.brief, 8);
  const org = typeof b.orgId === "string" ? await orgFor(b.orgId, user.id) : null;
  await createAdminClient().from("talent_searches").insert({
    user_id: user.id, org_id: org?.org.id ?? null, query: q || "(edited filters)", genres: read.brief.genres, city: read.brief.city,
    event_date: read.brief.date, budget_pence: read.brief.budget_pence, results: list.length, created_at: new Date().toISOString(),
  }).then(({ error }) => error && console.error("[talent search log]", error.message));
  return NextResponse.json({ brief: read.brief, chips: briefChips(read.brief), ai: read.ai, results: list.map((r) => ({ id: r.id, username: r.username, name: r.name, avatar: r.avatar, roles: r.roles, genres: r.genres, city: r.city, fromPence: r.fromPence, reasons: r.reasons })) });
}
