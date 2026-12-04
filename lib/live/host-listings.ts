import type { SupabaseClient } from "@supabase/supabase-js";

/** The host's own products they can pin in a live or session (marketplace + licences). */
export async function hostListings(supabase: SupabaseClient, userId: string) {
  const [{ data: market }, { data: licences }] = await Promise.all([
    supabase.from("marketplace_listings").select("id, title, price_pence, kind").eq("seller_id", userId).eq("status", "active").order("created_at", { ascending: false }).limit(30),
    supabase.from("licence_listings").select("id, track_title, price_creator, price_commercial, price_sync").eq("owner_id", userId).eq("status", "active").order("created_at", { ascending: false }).limit(30),
  ]);
  return [
    ...(market ?? []).map((m) => ({ kind: "marketplace" as const, id: m.id as string, title: m.title as string, sub: String(m.kind).replace("_", " "), pence: m.price_pence as number })),
    ...(licences ?? []).map((l) => ({
      kind: "licence" as const,
      id: l.id as string,
      title: `Licence "${l.track_title}"`,
      sub: "licence",
      pence: Math.min(...[l.price_creator, l.price_commercial, l.price_sync].filter((x): x is number => x != null)),
    })),
  ];
}
