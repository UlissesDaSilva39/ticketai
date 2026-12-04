import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { tooMany } from "@/lib/security/route-guard";

export const dynamic = "force-dynamic";

// POST /api/pro-waitlist { email, role, monthlyRevenue } : join the Pro waitlist.
// Saved in the database. The answer is the same whether or not the email was already
// on the list, so the list can't be used to check who has signed up.
export async function POST(req: NextRequest) {
  const limited = await tooMany(req, "pro-waitlist", 5, 60 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body?.email ?? "").trim().toLowerCase().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Valid email required" }, { status: 400 });
    }
    const role = String(body?.role ?? "artist").trim().slice(0, 40);
    const monthlyRevenue = String(body?.monthlyRevenue ?? "unknown").trim().slice(0, 40);
    const { error } = await createAdminClient().from("pro_waitlist").upsert({ email, role, monthly_revenue: monthlyRevenue }, { onConflict: "email", ignoreDuplicates: true });
    if (error) {
      console.error("[pro-waitlist]", error.message);
      return NextResponse.json({ error: "Couldn't join the waitlist right now. Please try again." }, { status: 503 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[pro-waitlist]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function GET() {
  const { count } = await createAdminClient().from("pro_waitlist").select("id", { count: "exact", head: true });
  return NextResponse.json({ count: count ?? 0 });
}
