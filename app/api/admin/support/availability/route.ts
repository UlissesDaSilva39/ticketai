import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";

export const dynamic = "force-dynamic";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// PUT /api/admin/support/availability { days: [{ weekday, active, start_time, end_time, slot_minutes }] }  (admins only)
// One set of hours per weekday (London time). Turning a day off keeps the row, it just stops offering slots.
export async function PUT(req: NextRequest) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const b = await req.json().catch(() => ({}));
  const days = Array.isArray(b.days) ? b.days : [];
  for (const d of days) {
    if (!Number.isInteger(d.weekday) || d.weekday < 0 || d.weekday > 6) return NextResponse.json({ error: "Unknown day." }, { status: 400 });
    if (!TIME.test(d.start_time) || !TIME.test(d.end_time) || d.end_time <= d.start_time) return NextResponse.json({ error: "Each day needs a start time before its end time." }, { status: 400 });
    if (![15, 20, 30, 45, 60].includes(d.slot_minutes)) return NextResponse.json({ error: "Call length must be 15, 20, 30, 45 or 60 minutes." }, { status: 400 });
  }
  const admin = createAdminClient();
  const { data: existing, error: readErr } = await admin.from("support_availability").select("id, weekday").order("created_at");
  if (readErr) return NextResponse.json({ error: "Couldn't load the current hours." }, { status: 500 });
  for (const d of days) {
    const rows = (existing ?? []).filter((r) => r.weekday === d.weekday);
    const values = { active: !!d.active, start_time: d.start_time, end_time: d.end_time, slot_minutes: d.slot_minutes };
    const res = rows.length
      ? await admin.from("support_availability").update(values).eq("id", rows[0].id)
      : await admin.from("support_availability").insert({ weekday: d.weekday, ...values });
    if (res.error) return NextResponse.json({ error: "Couldn't save the hours." }, { status: 500 });
    // Extra rows for the same day (older setups) are switched off, not deleted.
    if (rows.length > 1) await admin.from("support_availability").update({ active: false }).in("id", rows.slice(1).map((r) => r.id));
  }
  await audit(gate.user.id, "support_hours.update", { type: "support_hours" });
  return NextResponse.json({ ok: true });
}
