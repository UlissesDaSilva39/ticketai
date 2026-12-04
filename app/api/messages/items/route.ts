import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { loadItems } from "@/lib/posts/shop-server";

export const dynamic = "force-dynamic";
const KINDS = new Set(["listing", "gear", "service", "licence", "event"]);
const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/messages/items { refs: [{ kind, id }] }: product cards for GRID links in a chat.
// Only public listing fields; items that can't be bought right now come back as unavailable.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`msg-items:${user.id}`, 60, 60_000).ok) return NextResponse.json({ items: {} }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const refs = (Array.isArray(b.refs) ? b.refs : []).filter((r: { kind?: unknown; id?: unknown }) => typeof r?.kind === "string" && KINDS.has(r.kind) && typeof r?.id === "string" && UUID.test(r.id)).slice(0, 30) as { kind: string; id: string }[];
  if (!refs.length) return NextResponse.json({ items: {} });
  const map = await loadItems(refs);
  const items: Record<string, unknown> = {};
  for (const r of refs) {
    // Links say "listing" for any marketplace item; the card knows if it's gear or digital.
    const i = map.get(`${r.kind}:${r.id}`) ?? (r.kind === "listing" ? map.get(`gear:${r.id}`) : r.kind === "gear" ? map.get(`listing:${r.id}`) : undefined);
    if (i) items[`${r.kind}:${r.id}`] = i;
  }
  return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
}
