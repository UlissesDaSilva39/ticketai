// Door check-in rules (pure, unit-tested).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a scanned code points to. Accepts the plain code (email PDF / wallet pass)
 *  and the in-app QR "GRID-TICKET:<ticket id>:<code>". */
export function parseScan(raw: unknown): { qrCode: string; ticketId: string | null } | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v || v.length > 200) return null;
  const m = /^GRID-TICKET:([^:]+):(.+)$/i.exec(v);
  if (m) return UUID.test(m[1]) && m[2].length <= 100 ? { ticketId: m[1].toLowerCase(), qrCode: m[2] } : null;
  return { ticketId: null, qrCode: v };
}

/** Why a ticket can't be let in, or null if it can. */
export function refusal(status: string | null | undefined, checkedInAt: string | null | undefined): string | null {
  if (checkedInAt || status === "used") return "Already checked in";
  if (status === "returned" || status === "resold") return "This ticket was returned or resold, so it's no longer valid";
  if (status === "refunded") return "This ticket was refunded";
  if (status === "cancelled") return "This ticket was cancelled";
  return null;
}

/** Only the event's organiser (or a GRID admin) can check people in. */
export const canCheckIn = (userId: string, organizerId: string | null | undefined, isAdmin: boolean) => isAdmin || (!!organizerId && organizerId === userId);
