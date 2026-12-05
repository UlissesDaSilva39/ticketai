// GRID Business contracts: starter templates, input checks and a line-by-line
// "what changed" between versions (pure, unit-tested). Templates are a
// starting point, not legal advice.
export const CONTRACT_STATUS = [
  { id: "draft", label: "Draft", tone: "gray" }, { id: "sent", label: "Sent", tone: "blue" },
  { id: "signed", label: "Signed", tone: "emerald" }, { id: "cancelled", label: "Cancelled", tone: "red" },
] as const;

export type TemplateVars = { org: string; other: string; date: string; venue: string; fee: string };
export const TEMPLATES: { id: string; label: string; body: (v: TemplateVars) => string }[] = [
  { id: "blank", label: "Blank", body: () => "" },
  { id: "performance", label: "Performance agreement", body: (v) => `PERFORMANCE AGREEMENT

Between: ${v.org} ("the Promoter")
And: ${v.other} ("the Artist")

1. Performance
Date: ${v.date}
Venue: ${v.venue}
Set length: [minutes]   Arrival / soundcheck: [time]

2. Fee
The Promoter will pay the Artist ${v.fee}.
Deposit: [amount] on signing. Balance: [amount] on the night / within [7] days.

3. Technical and hospitality
As per the Artist's technical rider (attached). Guest list: [number].

4. Cancellation
If the Promoter cancels less than [30] days before the date, the deposit is kept by the Artist.
If the Artist cancels, the deposit is returned in full.
Neither side is responsible for cancellation caused by events outside their control.

5. Recording and promotion
The performance may not be recorded or broadcast without the Artist's written permission.
The Promoter may use the Artist's name and approved photos to promote the show.

Signed for the Promoter: ____________________  Date: ________
Signed by the Artist:    ____________________  Date: ________
` },
  { id: "studio", label: "Studio session booking", body: (v) => `STUDIO SESSION BOOKING

Studio: ${v.org}
Client: ${v.other}
Session: ${v.date} at ${v.venue}

1. Fee: ${v.fee} for [hours] hours, including engineer. Extra time: [rate] per hour.
2. Deposit: [amount] to confirm the booking; non-refundable less than [72] hours before the session.
3. Files: stems and session files are delivered within [5] working days of full payment.
4. Ownership: the Client owns the recordings made in the session once paid in full.
5. Care: the Client is responsible for damage caused by them or their guests.

Signed for the Studio: ____________________  Date: ________
Signed by the Client:  ____________________  Date: ________
` },
];

export const tidyBody = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trimEnd().slice(0, 60000) : "");

export type DiffLine = { kind: "same" | "add" | "del"; text: string };
/** Line diff (longest common subsequence). Up to 2,000 lines each side. */
export function lineDiff(a: string, b: string): DiffLine[] {
  const A = a.split("\n").slice(0, 2000), B = b.split("\n").slice(0, 2000);
  const n = A.length, m = B.length;
  const L: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ kind: "same", text: A[i] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ kind: "del", text: A[i++] });
    else out.push({ kind: "add", text: B[j++] });
  }
  while (i < n) out.push({ kind: "del", text: A[i++] });
  while (j < m) out.push({ kind: "add", text: B[j++] });
  return out;
}
