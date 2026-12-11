import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { ctaFor, isPublicNow, typeBadge } from "@/lib/posts/kinds";
import { loadItems } from "@/lib/posts/shop-server";
import { gbp, type ShopItem } from "@/lib/posts/shop";
import { promotedIds } from "@/lib/promote/server";
import { rotatePromoted } from "@/lib/posts/reposts";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const short = (t: unknown, n = 60) => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};
const day = (iso: unknown) => (iso ? new Date(String(iso)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }) : null);

// GET /api/feed/promoted — the "Promoted on GRID" strip at the top of Home.
// Boosted posts right now (paid boosts and the Premium monthly boost), only public live posts,
// up to 3 at a time, rotated fairly per viewer every hour.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const [premium, paid, hidden] = await Promise.all([
    admin.from("post_boosts").select("post_id").gt("ends_at", nowIso).order("starts_at", { ascending: false }).limit(30),
    promotedIds("post").catch(() => [] as string[]),
    hiddenUserIds(user?.id),
  ]);
  const ids = [...new Set([...paid, ...((premium.error ? [] : premium.data) ?? []).map((b) => b.post_id as string)])];
  if (!ids.length) return NextResponse.json({ items: [] });

  const { data: rows } = await admin.from("posts").select("*").in("id", ids);
  const ok = ((rows ?? []) as Row[]).filter((p) => isPublicNow(p) && !hidden.includes(String(p.author_id)));
  const hour = nowIso.slice(0, 13);
  const pick = rotatePromoted(ok.map((p) => String(p.id)), `${user?.id ?? "guest"}|${hour}`);
  const chosen = pick.map((id) => ok.find((p) => p.id === id)!).filter(Boolean);
  if (!chosen.length) return NextResponse.json({ items: [] });

  const authorIds = [...new Set(chosen.map((p) => String(p.author_id)))];
  const eventIds = [...new Set(chosen.map((p) => p.event_id).filter(Boolean) as string[])];
  const refs = chosen.filter((p) => p.item_kind && p.item_id).map((p) => ({ kind: String(p.item_kind), id: String(p.item_id) }));
  const [{ data: people }, { data: events }, items] = await Promise.all([
    admin.from("profiles").select("id, full_name, username, avatar_url").in("id", authorIds),
    eventIds.length ? admin.from("events").select("id, title, start_date, hero_image").in("id", eventIds) : Promise.resolve({ data: [] as Row[] }),
    refs.length ? loadItems(refs).catch(() => new Map<string, ShopItem>()) : Promise.resolve(new Map<string, ShopItem>()),
  ]);
  const person = new Map((people ?? []).map((p) => [String(p.id), p]));
  const event = new Map(((events ?? []) as Row[]).map((e) => [String(e.id), e]));

  return NextResponse.json({
    items: chosen.map((p) => {
      const a = person.get(String(p.author_id));
      const e = p.event_id ? event.get(String(p.event_id)) : undefined;
      const item = p.item_kind && p.item_id ? (items as Map<string, ShopItem>).get(`${p.item_kind}:${p.item_id}`) : undefined;
      const cta = ctaFor(p as { cta_kind?: string | null; cta_url?: string | null; event_id?: string | null; post_type?: string | null });
      const name = a?.full_name && !String(a.full_name).includes("@") ? String(a.full_name) : String(a?.username ?? "GRID member");
      const price = item?.pricePence != null ? `${item.priceFrom ? "From " : ""}${gbp(item.pricePence)}` : item?.free ? "Free" : null;
      const sub = [price, day(e?.start_date), !price && !e ? (p.audio_artist ? short(p.audio_artist, 30) : typeBadge(p.post_type as string | null)) : null].filter(Boolean).join(" · ");
      // The button opens GRID pages directly; outside links open the post, where the real button is.
      const action = item?.available ? { label: item.action.label, href: `/post/${p.id}` } : cta ? { label: cta.label, href: cta.external ? `/post/${p.id}` : cta.href } : { label: "View post", href: `/post/${p.id}` };
      return {
        id: String(p.id),
        title: short(p.audio_title || item?.title || e?.title || p.body) || "Promoted post",
        image: (p.image_url as string) || item?.cover || (e?.hero_image as string) || null,
        author: { name, username: (a?.username as string) ?? null, avatar: (a?.avatar_url as string) ?? null },
        sub: sub || null,
        action,
        mine: !!user && p.author_id === user.id,
      };
    }),
  });
}
