import { logSecurityEvent } from "@/lib/security/events";
import { NextRequest, NextResponse } from "next/server";
import { bearerMatches } from "@/lib/security/route-guard";
import { runTrustJobs } from "@/lib/trust/jobs";

export const dynamic = "force-dynamic";

// Daily: renewal and trial reminders, price/fee change emails, the email backup digest.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET && process.env.NODE_ENV === "production") return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  if (process.env.CRON_SECRET && !bearerMatches(req, process.env.CRON_SECRET)) { logSecurityEvent({ event: "authn_cron_fail", path: "/api/cron/trust" }); return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  return NextResponse.json({ ok: true, ...(await runTrustJobs()) });
}
