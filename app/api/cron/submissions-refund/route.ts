import { logSecurityEvent } from "@/lib/security/events";
import { NextRequest, NextResponse } from "next/server";
import { refundOverdue } from "@/lib/submissions/server";
import { settleDue } from "@/lib/live/session-pay";
import { bearerMatches } from "@/lib/security/route-guard";

export const dynamic = "force-dynamic";

// Daily: refund paid demos/messages that weren't answered within 7 days, and settle
// GRID Sessions (pay hosts, refund what wasn't earned, cancel paid sessions that never started).
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }
  if (process.env.CRON_SECRET && !bearerMatches(req, process.env.CRON_SECRET)) {
    { logSecurityEvent({ event: "authn_cron_fail", path: "/api/cron/submissions-refund" }); return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  }
  const refunded = await refundOverdue(100);
  const sessions = await settleDue(50).catch((e) => (console.error("[cron] sessions settle failed", e instanceof Error ? e.message : e), { sessions: 0 }));
  return NextResponse.json({ refunded, sessions });
}
