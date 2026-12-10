import { logSecurityEvent } from "@/lib/security/events";
import { NextRequest, NextResponse } from "next/server";
import { bearerMatches } from "@/lib/security/route-guard";
import { runBoostJobs } from "@/lib/promote/results";

export const dynamic = "force-dynamic";

// Daily: refund unused days of boosts whose item was removed, send results reports, and the "doing well" nudge.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET && process.env.NODE_ENV === "production") return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  if (process.env.CRON_SECRET && !bearerMatches(req, process.env.CRON_SECRET)) { logSecurityEvent({ event: "authn_cron_fail", path: "/api/cron/boosts" }); return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  return NextResponse.json({ ok: true, ...(await runBoostJobs()) });
}
