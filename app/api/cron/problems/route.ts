import { logSecurityEvent } from "@/lib/security/events";
import { NextRequest, NextResponse } from "next/server";
import { runDueJobs } from "@/lib/problems/server";
import { bearerMatches } from "@/lib/security/route-guard";

export const dynamic = "force-dynamic";

// Problem centre deadlines: send a case to the GRID team when the seller misses the 24 hours
// (or the buyer doesn't answer an offer), and remind sellers 4 hours before. The same check also
// runs whenever a case or the queue is opened, so cases move on time between daily runs.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET && process.env.NODE_ENV === "production") return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  if (process.env.CRON_SECRET && !bearerMatches(req, process.env.CRON_SECRET)) { logSecurityEvent({ event: "authn_cron_fail", path: "/api/cron/problems" }); return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  return NextResponse.json({ ok: true, ...(await runDueJobs(true)) });
}
