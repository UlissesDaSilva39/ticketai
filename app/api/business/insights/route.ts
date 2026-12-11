import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/orgs/server";
import { entitlement } from "@/lib/entitlements/server";
import { TALENT_CITIES } from "@/lib/bookings/core";
import { insights, searchedGenres, type InsightKind } from "@/lib/bookings/talent";

export const dynamic = "force-dynamic";
const FREE = 10, FULL = 100;
const KINDS: InsightKind[] = ["rising", "booked", "reviewed"];
const cell = (v: unknown) => { const s = String(v ?? ""); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };

// GET /api/business/insights?city=&kind=rising|booked|reviewed&format=csv
// Top 10 for everyone; Premium sees up to 100 and can download a spreadsheet.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const user = await currentUser();
  let city = (sp.get("city") ?? "").replace(/[^\p{L} '-]/gu, "").trim().slice(0, 60);
  if (!city && user) {
    const { data } = await createAdminClient().from("profiles").select("city").eq("id", user.id).maybeSingle();
    city = ((data?.city as string) ?? "").split(",")[0].trim();
  }
  if (!city) city = "London";
  const kind = (KINDS as string[]).includes(sp.get("kind") ?? "") ? (sp.get("kind") as InsightKind) : "rising";
  const full = user ? Boolean(await entitlement(user.id, "talent_insights_full").catch(() => false)) : false;
  if (sp.get("format") === "csv") {
    if (!full) return NextResponse.json({ error: "Downloads come with Premium.", upgrade: "/pro" }, { status: 402 });
    const rows = await insights(city, kind, FULL);
    const csv = ["Rank,Artist,Username,Genre,Value,Detail,Rating,Reviews", ...rows.map((r, i) => [i + 1, r.name, `@${r.username}`, r.genre, r.value, r.label, r.rating ?? "", r.reviews].map(cell).join(","))].join("\n") + "\n";
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="grid-talent-${kind}-${city.toLowerCase().replace(/\s+/g, "-")}.csv"`, "Cache-Control": "no-store" } });
  }
  const [all, genres] = await Promise.all([insights(city, kind, FULL), searchedGenres(city)]);
  return NextResponse.json({ city, kind, full, total: all.length, rows: full ? all : all.slice(0, FREE), hidden: full ? 0 : Math.max(0, all.length - FREE), genres, cities: TALENT_CITIES }, { headers: { "Cache-Control": "private, no-store" } });
}
