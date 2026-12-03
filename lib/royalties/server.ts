// Server-only: everything the Royalties page shows for one member.
import { createAdminClient } from "@/lib/supabase/admin";
import { missingMoney, type Category } from "./parse";
import { summariseRoyalties, type MoneyLine } from "./summary";

export type Statement = { id: string; source: string; filename: string | null; period_start: string | null; period_end: string | null; line_count: number; total_gbp: number; currencies: string[]; created_at: string };

export async function loadRoyalties(uid: string) {
  const admin = createAdminClient();
  const [st, ln, orders, deals, splits] = await Promise.all([
    admin.from("royalty_statements").select("id, source, filename, period_start, period_end, line_count, total_gbp, currencies, created_at").eq("user_id", uid).order("created_at", { ascending: false }),
    admin.from("royalty_lines").select("period, category, title, source, store, amount_gbp").eq("user_id", uid).limit(200000),
    admin.from("marketplace_orders").select("amount_pence, paid_at, created_at, marketplace_listings(title)").eq("seller_id", uid).eq("status", "paid").limit(20000),
    admin.from("licence_deals").select("amount_pence, paid_at, created_at, licence_listings(track_title)").eq("seller_id", uid).eq("status", "active").limit(20000),
    admin.from("splits").select("track_title").eq("user_id", uid).limit(2000),
  ]);
  if (st.error) throw new Error(st.error.message);
  const month = (iso: string) => `${iso.slice(0, 7)}-01`;
  type Sale = { amount_pence: number; paid_at: string | null; created_at: string; marketplace_listings?: { title: string } | null; licence_listings?: { track_title: string } | null };
  const grid: MoneyLine[] = [
    ...((orders.data ?? []) as unknown as Sale[]).map((o) => ({ period: month(o.paid_at ?? o.created_at), category: "grid" as Category, title: o.marketplace_listings?.title ?? "Marketplace sale", source: "grid", store: "GRID Marketplace", amount_gbp: o.amount_pence / 100 })),
    ...((deals.data ?? []) as unknown as Sale[]).map((d) => ({ period: month(d.paid_at ?? d.created_at), category: "grid" as Category, title: d.licence_listings?.track_title ?? "Music licence", source: "grid", store: "GRID Licensing", amount_gbp: d.amount_pence / 100 })),
  ];
  const imported = ((ln.data ?? []) as MoneyLine[]).map((l) => ({ ...l, amount_gbp: Number(l.amount_gbp) }));
  const lines = [...imported, ...grid];
  const statements = ((st.data ?? []) as Statement[]).map((s) => ({ ...s, total_gbp: Number(s.total_gbp) }));
  const sources = new Set(statements.map((s) => s.source));
  const missing = missingMoney({
    sources,
    distributorTracks: imported.filter((l) => l.category === "streaming").map((l) => l.title),
    prsTracks: imported.filter((l) => l.source === "prs").map((l) => l.title),
    splitTitles: (splits.error ? [] : splits.data ?? []).map((s) => s.track_title as string),
  });
  return { statements, summary: summariseRoyalties(lines), missing, gridLines: grid.length };
}
