import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { listingItem } from "@/lib/posts/shop";
import { displayName } from "@/lib/live/server";
import { sessionFormatLabel, sessionWhen } from "@/lib/live/sessions";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";

export const dynamic = "force-dynamic";

// GET /api/messages/for-you: the inbox's "For you" panel when no chat is open:
// people you follow but haven't messaged, the next GRID Session, and a popular Shop item.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const hidden = new Set(await hiddenUserIds(user.id));

  const [{ data: follows }, { data: convs }, sessionsRes, { data: shop }] = await Promise.all([
    admin.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "user").order("created_at", { ascending: false }).limit(50),
    admin.from("conversations").select("participant_a, participant_b").or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`).limit(500),
    admin.from("live_streams").select("id, host_id, title, format, status, scheduled_for").not("format", "is", null).in("status", ["live", "scheduled"]).neq("host_id", user.id).order("status", { ascending: true }).order("scheduled_for", { ascending: true }).limit(5),
    admin.from("marketplace_listings").select("id, seller_id, kind, title, price_pence, pay_what_you_want, cover_url, status, sales_count").eq("status", "active").in("kind", ["beat", "sample_pack", "merch"]).neq("seller_id", user.id).order("sales_count", { ascending: false }).limit(5),
  ]);

  const talked = new Set((convs ?? []).flatMap((c) => [c.participant_a, c.participant_b]));
  const candidates = (follows ?? []).map((f) => f.target_id as string).filter((id) => id !== user.id && !talked.has(id) && !hidden.has(id)).slice(0, 2);
  const { data: people } = candidates.length ? await admin.from("profiles").select("id, full_name, username, avatar_url, role, city").in("id", candidates) : { data: [] as { id: string; full_name: string | null; username: string | null; avatar_url: string | null; role: string | null; city: string | null }[] };

  const s = sessionsRes.error ? null : (sessionsRes.data ?? []).find((x) => !hidden.has(x.host_id)) ?? null;
  const shopOk = (shop ?? []).filter((l) => !hidden.has(l.seller_id));
  const shopRates = await sellerFeeRates(shopOk.map((l) => l.seller_id as string)); // prices include GRID's fee
  const item = shopOk.map((l) => listingItem(l, shopRates.get(l.seller_id as string))).find((i) => i.available) ?? null;

  return NextResponse.json(
    {
      people: (people ?? []).map((p) => ({ id: p.id, name: displayName(p), username: p.username, avatar: p.avatar_url, sub: [p.role, p.city].filter(Boolean).join(" · ") })),
      session: s ? { id: s.id, title: s.title, live: s.status === "live", label: [sessionFormatLabel(s.format), s.status === "live" ? "Live now" : sessionWhen(s.scheduled_for)].filter(Boolean).join(" · ") } : null,
      item,
    },
    { headers: { "cache-control": "no-store" } }
  );
}
