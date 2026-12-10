import { logSecurityEvent } from "@/lib/security/events";
import { NextRequest, NextResponse } from "next/server";
import { runReviewAsks } from "@/lib/reviews/server";
import { bearerMatches } from "@/lib/security/route-guard";

export const dynamic = "force-dynamic";

// Daily: ask both sides of each newly completed order for a review, and remind once after 7 days.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET && process.env.NODE_ENV === "production") return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  if (process.env.CRON_SECRET && !bearerMatches(req, process.env.CRON_SECRET)) { logSecurityEvent({ event: "authn_cron_fail", path: "/api/cron/reviews" }); return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  return NextResponse.json({ ok: true, ...(await runReviewAsks()) });
}
