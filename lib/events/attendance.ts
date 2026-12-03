// Attendance report maths for an event (pure, unit-tested).
export type TicketRow = { ticket_type: string | null; price: number | string | null; status: string | null; checked_in_at: string | null };

export type Attendance = {
  sold: number; checkedIn: number; notYet: number; cancelled: number; rate: number;
  ended: boolean;
  byType: { type: string; sold: number; checkedIn: number; rate: number }[];
  arrivals: { label: string; count: number }[]; // per 30 minutes, UK time
  firstIn: string | null; lastIn: string | null;
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const ukTime = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

export function attendance(rows: TicketRow[], eventStart: string | null, now = new Date()): Attendance {
  const live = rows.filter((r) => r.status !== "cancelled" && r.status !== "refunded");
  const isIn = (r: TicketRow) => !!r.checked_in_at || r.status === "used";
  const checkedIn = live.filter(isIn).length;
  const types = new Map<string, { sold: number; checkedIn: number }>();
  for (const r of live) {
    const t = (r.ticket_type || "General").slice(0, 60);
    const x = types.get(t) ?? { sold: 0, checkedIn: 0 };
    x.sold++;
    if (isIn(r)) x.checkedIn++;
    types.set(t, x);
  }
  // Arrivals in 30-minute slots, from first to last check-in.
  const times = live.map((r) => r.checked_in_at).filter(Boolean).map((s) => new Date(s!)).filter((d) => !isNaN(d.getTime())).sort((a, b) => a.getTime() - b.getTime());
  const arrivals: { label: string; count: number }[] = [];
  if (times.length) {
    const slot = 30 * 60000;
    const start = Math.floor(times[0].getTime() / slot) * slot;
    const end = Math.floor(times[times.length - 1].getTime() / slot) * slot;
    const n = Math.min(48, (end - start) / slot + 1);
    for (let i = 0; i < n; i++) arrivals.push({ label: ukTime(new Date(start + i * slot)), count: 0 });
    for (const t of times) {
      const i = Math.floor((t.getTime() - start) / slot);
      if (i < arrivals.length) arrivals[i].count++;
    }
  }
  const ended = !!eventStart && now.getTime() > new Date(eventStart).getTime() + 12 * 3600000;
  return {
    sold: live.length, checkedIn, notYet: live.length - checkedIn, cancelled: rows.length - live.length, rate: pct(checkedIn, live.length), ended,
    byType: [...types.entries()].map(([type, x]) => ({ type, ...x, rate: pct(x.checkedIn, x.sold) })).sort((a, b) => b.sold - a.sold),
    arrivals,
    firstIn: times[0]?.toISOString() ?? null, lastIn: times[times.length - 1]?.toISOString() ?? null,
  };
}

/** CSV with one row per ticket (no buyer names or emails). */
export function attendanceCsv(rows: (TicketRow & { id: string })[]) {
  const esc = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
  const head = ["ticket_id", "ticket_type", "price", "status", "checked_in_at"];
  return [head.join(","), ...rows.map((r) => [r.id, r.ticket_type, r.price, r.status, r.checked_in_at].map(esc).join(","))].join("\n");
}
