import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runServiceJobs } from "@/lib/services/orders";
import { sellersById } from "@/lib/services/server";

export const dynamic = "force-dynamic";

// GET /api/services/orders: my orders as a buyer and as a seller.
export async function GET() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  await runServiceJobs(20).catch(() => undefined);
  const admin = createAdminClient();
  const cols = "id, seller_id, buyer_id, kind, title, status, total_pence, price_pence, seller_fee_pence, paid_pence, seller_earn_pence, released, event_date, due_at, created_at";
  const [selling, buying] = await Promise.all([
    admin.from("service_orders").select(cols).eq("seller_id", user.id).neq("status", "pending_payment").order("created_at", { ascending: false }).limit(100),
    admin.from("service_orders").select(cols).eq("buyer_id", user.id).neq("status", "pending_payment").order("created_at", { ascending: false }).limit(100),
  ]);
  if (selling.error) return NextResponse.json({ selling: [], buying: [], setupPending: true });
  const people = await sellersById([...(selling.data ?? []).map((o) => o.buyer_id), ...(buying.data ?? []).map((o) => o.seller_id)]);
  const shape = (o: Record<string, unknown>, other: string) => ({ ...o, other: people.get(other)?.name ?? "GRID member" });
  return NextResponse.json({
    selling: (selling.data ?? []).map((o) => shape(o, o.buyer_id)),
    buying: (buying.data ?? []).map((o) => shape(o, o.seller_id)),
  });
}
