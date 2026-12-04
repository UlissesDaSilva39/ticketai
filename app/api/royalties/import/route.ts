import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkOwner } from "@/lib/link/auth";
import { entitlement } from "@/lib/entitlements/server";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { clean } from "@/lib/support/input";
import { isSource, readStatement, SOURCES, type Mapping } from "@/lib/royalties/parse";
import { safeMessage } from "@/lib/security/api-error";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 5 * 1024 * 1024;

// POST /api/royalties/import { filename, source, csv, mapping?, fx? }
// Imports one royalty statement. The file is parsed here again from the raw CSV.
export async function POST(req: NextRequest) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const uid = gate.user.id;
  if (!(await rateLimitShared(`royalty-import:${uid}`, 20, 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Too many imports. Please try again in an hour." }, { status: 429 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES * 1.2) return NextResponse.json({ error: "That file is too big (5 MB max). Export one year or less at a time." }, { status: 413 });
  const b = await req.json().catch(() => ({}));
  if (typeof b.csv !== "string" || !b.csv.trim()) return NextResponse.json({ error: "Choose a CSV file first." }, { status: 400 });
  if (b.csv.length > MAX_BYTES) return NextResponse.json({ error: "That file is too big (5 MB max). Export one year or less at a time." }, { status: 413 });

  const admin = createAdminClient();
  const limit = await entitlement(uid, "royalty_statements");
  const { count } = await admin.from("royalty_statements").select("id", { count: "exact", head: true }).eq("user_id", uid);
  if ((count ?? 0) >= limit) return NextResponse.json({ error: `Your plan includes ${limit} statement. Upgrade to GRID Pro to import as many as you like.`, code: "limit" }, { status: 403 });

  const fx: Record<string, number> = {};
  for (const [k, v] of Object.entries(b.fx && typeof b.fx === "object" ? b.fx : {})) if (/^[A-Z]{3}$/.test(k) && typeof v === "number" && v > 0 && v < 10) fx[k] = v;
  const mapping = b.mapping && typeof b.mapping === "object" ? (Object.fromEntries(Object.entries(b.mapping).filter(([, v]) => typeof v === "string" && v)) as Mapping) : undefined;

  let parsed;
  try {
    parsed = readStatement(b.csv, { source: isSource(b.source) ? b.source : undefined, mapping, fx, fallbackPeriod: typeof b.fallbackPeriod === "string" && /^\d{4}-\d{2}-01$/.test(b.fallbackPeriod) ? b.fallbackPeriod : undefined });
  } catch (e) {
    return NextResponse.json({ error: safeMessage(e, "We couldn't read that file.", '/api/royalties/import') }, { status: 400 });
  }
  if (!parsed.lines.length) return NextResponse.json({ error: parsed.missingRates.length ? `Add an exchange rate for ${parsed.missingRates.join(", ")}.` : "No rows with an amount, title and month were found. Check the columns you chose." }, { status: 400 });

  const source = parsed.source;
  const category = SOURCES[source].category;
  const { data: st, error } = await admin
    .from("royalty_statements")
    .insert({ user_id: uid, source, filename: clean(b.filename, 120) || null, currencies: parsed.currencies, fx, period_start: parsed.period_start, period_end: parsed.period_end, line_count: parsed.lines.length, total_gbp: Math.round(parsed.total_gbp * 10000) / 10000 })
    .select("id")
    .single();
  if (error || !st) {
    console.error("[royalty-import]", error?.message);
    return NextResponse.json({ error: "Couldn't save the statement. Please try again." }, { status: 500 });
  }
  for (let i = 0; i < parsed.lines.length; i += 1000) {
    const chunk = parsed.lines.slice(i, i + 1000).map((l) => ({ statement_id: st.id, user_id: uid, source, category, ...l }));
    const { error: e2 } = await admin.from("royalty_lines").insert(chunk);
    if (e2) {
      console.error("[royalty-import] lines:", e2.message);
      // Remove the half-saved statement we just created, so the totals stay right.
      await admin.from("royalty_statements").delete().eq("id", st.id).eq("user_id", uid);
      return NextResponse.json({ error: "Couldn't save all the lines. Nothing was imported; please try again." }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true, id: st.id, lines: parsed.lines.length, skipped: parsed.skipped, total_gbp: parsed.total_gbp, truncated: parsed.truncated });
}
