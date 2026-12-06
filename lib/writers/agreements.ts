// GRID Writers Room agreement templates (safe for browser and server).
// IMPORTANT: working templates, not legal advice. Have a UK music solicitor review
// them; bump the version string whenever the wording changes (signed copies keep
// the exact text they were signed with).

export const COWRITE_VERSION = "GRID-CWA-1.0";
export const ARRANGER_VERSION = "GRID-ARR-1.0";
export type Template = "cowrite" | "arranger";
export const TEMPLATE_NAME: Record<Template, string> = { cowrite: "Co-Writing & Split Agreement", arranger: "Arranger Agreement" };

export type WriterLine = { userId: string; name: string; role: string; pct: number; pro: string | null; ipi: string | null };

export type CowriteFields = {
  sheetVersion: number;
  leadId: string;
  outsideLimitPence: number;   // licences outside GRID above this need approval
  approvalPct: number;         // % of Writer Shares needed to approve
  samples: string;             // "" = none
};
export type ArrangerFields = {
  arrangerId: string;
  work: string;                // what the arranger delivers
  deliverBy: string;           // YYYY-MM-DD
  format: string;
  feePence: number;
  revisions: number;
  option: "buyout" | "share";
  sharePct: number;            // only for "share"
};

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${Number(n).toFixed(n % 1 ? 2 : 0)}%`;
const dateGB = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "[date]");

export function checkCowrite(f: Partial<CowriteFields>): string | null {
  if (!Number.isInteger(f.outsideLimitPence) || (f.outsideLimitPence as number) < 0 || (f.outsideLimitPence as number) > 10_000_000) return "Enter a limit between £0 and £100,000.";
  if (!Number.isInteger(f.approvalPct) || (f.approvalPct as number) < 51 || (f.approvalPct as number) > 100) return "Approval must be between 51% and 100%.";
  if (typeof f.samples !== "string" || f.samples.length > 500) return "Keep the samples note under 500 characters.";
  return null;
}
export function checkArranger(f: Partial<ArrangerFields>): string | null {
  if (!f.work || f.work.length < 3 || f.work.length > 300) return "Describe what the arranger will deliver.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.deliverBy ?? ""))) return "Pick a delivery date.";
  if (!f.format || f.format.length > 120) return "Say what format it will be delivered in.";
  if (!Number.isInteger(f.feePence) || (f.feePence as number) < 0 || (f.feePence as number) > 10_000_000) return "Enter a fee between £0 and £100,000.";
  if (!Number.isInteger(f.revisions) || (f.revisions as number) < 0 || (f.revisions as number) > 10) return "Revisions must be between 0 and 10.";
  if (f.option !== "buyout" && f.option !== "share") return "Choose buy-out or writer share.";
  if (f.option === "share" && !((f.sharePct as number) > 0 && (f.sharePct as number) < 100)) return "Enter the arranger's writer share.";
  return null;
}

export function buildCowrite(a: { title: string; altTitles?: string; writers: WriterLine[]; masterNote: string | null; leadName: string; date: string; version: number; f: CowriteFields }): string {
  const rows = a.writers.map((w) => `  • ${w.name}, ${w.role}, ${pct(w.pct)}${w.pro ? `, ${w.pro}` : ""}${w.ipi ? `, IPI ${w.ipi}` : ""}`).join("\n");
  return `${TEMPLATE_NAME.cowrite.toUpperCase()} (${COWRITE_VERSION})
Song: ${a.title}
Version: ${a.version} · Date: ${a.date}
Based on split sheet version ${a.f.sheetVersion}, signed by every writer on GRID.

This is a template agreement made on GRID. It is not legal advice.

1. THE SONG
1.1 The Writers named below have jointly written the musical work and lyrics called "${a.title}" (the "Song"), including all versions, edits and remixes of the composition made by the Writers.

2. SHARES
2.1 The Writers own the copyright in the Song in these shares (the "Writer Shares"):
${rows}
2.2 The Writer Shares total 100%. Unless the Writers agree otherwise in writing, each share applies to all income from the Song, including performance, mechanical, synchronisation and print income.

3. MASTER RECORDING
3.1 This agreement covers the Song (composition and lyrics) only. Ownership of any sound recording of the Song: ${a.masterNote || "not recorded in this agreement"}.

4. REGISTRATION
4.1 Each Writer will register the Song with their collecting society (for example PRS for Music and MCPS) using exactly these Writer Shares, and will not register different shares.
4.2 If a Writer has a publisher, that Writer is responsible for telling their publisher about this agreement.

5. LICENSING
5.1 Through GRID: the Writers agree that the Song may be offered for licence on GRID Licensing under the GRID Standard Music Licence, as a one-stop licence, at the prices shown in the GRID song room. They appoint ${a.leadName} as Lead Writer to manage that listing, including its prices and pausing it. Licence income from sales on GRID, after GRID's fee, is paid by GRID to each Writer in their Writer Share.
5.2 Outside GRID: no Writer may grant an exclusive licence of the Song, or a licence outside GRID for a fee above ${gbp(a.f.outsideLimitPence)}, without the written approval of Writers holding at least ${a.f.approvalPct}% of the Writer Shares.
5.3 Each Writer may perform the Song themselves, and is responsible for any licences their own performances need.

6. CREDITS
6.1 Each Writer will be credited as a writer of the Song wherever writers are credited, in the form they use on GRID.

7. CHANGES
7.1 The Writer Shares can only change by a new split sheet and a new version of this agreement signed by all Writers. Earlier versions stay on GRID as a record. A change never affects income from licences sold before it took effect.

8. ORIGINALITY AND SAMPLES
8.1 Each Writer confirms that their contribution is original and that they have not included any third-party material (including samples or interpolations) except: ${a.f.samples.trim() || "none"}. Any listed material must be cleared before the Song is released or licensed.

9. MORAL RIGHTS
9.1 Each Writer keeps their moral rights, and agrees that reasonable edits needed for a licence (such as cutting the Song to length) are not a breach of them.

10. DISPUTES AND LAW
10.1 The Writers will try to resolve any disagreement in good faith within 30 days, and may use GRID's dispute process.
10.2 This agreement is governed by the laws of England and Wales.

11. SIGNATURES
11.1 Each Writer signs electronically on GRID. GRID records the name they type, their GRID account, the date and time, and a fingerprint (SHA-256) of this exact text.`;
}

export function buildArranger(a: { title: string; arrangerName: string; commissioners: string[]; date: string; version: number; f: ArrangerFields }): string {
  const who = a.commissioners.join(", ") || "[Commissioning Writers]";
  const deal = a.f.option === "buyout"
    ? `3.1 Option A, buy-out: in return for the Fee, the Arranger assigns all copyright in the Arrangement to the Commissioning Writers. The Arranger has no share of the Song and no further income from it, and will be credited as "Arranger".`
    : `3.1 Option B, writer share: in return for the Fee, the Arranger receives a Writer Share of ${pct(a.f.sharePct)} in the Song. The other Writer Shares reduce in proportion, and the split sheet and Co-Writing & Split Agreement are updated and signed again by everyone.`;
  return `${TEMPLATE_NAME.arranger.toUpperCase()} (${ARRANGER_VERSION})
Song: ${a.title}
Version: ${a.version} · Date: ${a.date}
Commissioning Writers: ${who}
Arranger: ${a.arrangerName}

This is a template agreement made on GRID. It is not legal advice.

1. SERVICES
1.1 The Arranger will create the following for the Song (the "Arrangement"): ${a.f.work}.
1.2 Delivery by ${dateGB(a.f.deliverBy)}, as: ${a.f.format}.

2. FEE
2.1 The Commissioning Writers will pay the Arranger ${gbp(a.f.feePence)} (the "Fee"). Where the Fee is paid through GRID, GRID holds it until the Arrangement is delivered and approved, or until it is released automatically under GRID's terms.

3. RIGHTS
${deal}

4. REVISIONS
4.1 The Fee includes ${a.f.revisions} round${a.f.revisions === 1 ? "" : "s"} of revisions.

5. ORIGINALITY
5.1 The Arranger confirms the Arrangement is original and contains no uncleared third-party material.

6. LAW AND SIGNATURES
6.1 This agreement is governed by the laws of England and Wales.
6.2 The parties sign electronically on GRID. GRID records the name each party types, their GRID account, the date and time, and a fingerprint (SHA-256) of this exact text.`;
}
