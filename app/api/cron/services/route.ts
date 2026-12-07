import { logSecurityEvent } from "@/lib/security/events";
import { NextRequest, NextResponse } from "next/server";
import { runServiceJobs } from "@/lib/services/orders";
import { bearerMatches } from "@/lib/security/route-guard";

export const dynamic = "force-dynamic";

// Daily: release payments nobody disputed, mark balances due, expire unpaid checkouts.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET && process.env.NODE_ENV === "production") return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  if (process.env.CRON_SECRET && !bearerMatches(req, process.env.CRON_SECRET)) { logSecurityEvent({ event: "authn_cron_fail", path: "/api/cron/services" }); return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  await runServiceJobs(200);
  return NextResponse.json({ ok: true });
}
