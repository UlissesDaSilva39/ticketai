import { NextResponse } from "next/server";
import { loadAttendance } from "@/lib/events/attendance-server";
import { attendanceCsv } from "@/lib/events/attendance";

export const dynamic = "force-dynamic";

// GET: attendance CSV for the event's organizer (one row per ticket, no names or emails).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const d = await loadAttendance((await params).id);
  if (!d) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (d === "forbidden") return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(attendanceCsv(d.tickets), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="attendance-${d.event.id.slice(0, 8)}.csv"`, "cache-control": "no-store" },
  });
}
