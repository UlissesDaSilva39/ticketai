import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkOwner } from "@/lib/link/auth";
import { entitlement } from "@/lib/entitlements/server";

export const dynamic = "force-dynamic";

// GET /api/link/fans: download your fan email list as CSV (Premium).
export async function GET() {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  if (!(await entitlement(gate.user.id, "fan_email_export"))) return NextResponse.json({ error: "Downloading your fan list is part of GRID Premium." }, { status: 403 });
  const { data, error } = await createAdminClient().from("link_subscribers").select("email, created_at").eq("page_user_id", gate.user.id).order("created_at", { ascending: false }).limit(50000);
  if (error) return NextResponse.json({ error: "Couldn't load your fans." }, { status: 500 });
  // Cells starting with = + - @ are prefixed so spreadsheets don't run them as formulas.
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const csv = ["email,joined", ...(data ?? []).map((r) => `${cell(r.email)},${cell(r.created_at.slice(0, 10))}`)].join("\n");
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="grid-fans.csv"', "cache-control": "no-store" } });
}
