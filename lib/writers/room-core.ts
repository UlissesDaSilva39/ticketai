// The room as the container: pure rules for proposed splits, split history and imports.
// Safe for browser, server and tests. Percentages are worked in hundredths so they always add up.
import { checkShares, isWriterRole, type WriterRole } from "./core";

export type ShareLite = { userId: string; role: WriterRole; pct: number };
const h = (n: number) => Math.round(Number(n) * 100);
const pct = (hundredths: number) => hundredths / 100;
export const pctText = (n: number) => `${Number(n).toFixed(Number(n) % 1 ? 2 : 0).replace(/(\.\d)0$/, "$1")}%`;

/** Shares after inviting someone at `share`%, taken from the inviter's own share. */
export function inviteShares(base: ShareLite[], inviterId: string, inviteeId: string, role: WriterRole, share: number): { shares: ShareLite[] } | { error: string } {
  if (!(share > 0) || share >= 100 || h(share) !== share * 100) return { error: "Pick a share between 0.01% and 99.99%." };
  if (base.some((s) => s.userId === inviteeId)) return { error: "They're already on the split sheet." };
  const mine = base.find((s) => s.userId === inviterId);
  if (!mine) return { error: "You're not on the split sheet, so you can't offer part of your share. Invite without a %." };
  if (h(mine.pct) <= h(share)) return { error: `Your share is ${pctText(mine.pct)}, so you can offer up to ${pctText(pct(h(mine.pct) - 1))}.` };
  const shares = [...base.map((s) => (s.userId === inviterId ? { ...s, pct: pct(h(s.pct) - h(share)) } : { ...s })), { userId: inviteeId, role, pct: share }];
  const err = checkShares(shares);
  return err ? { error: err } : { shares };
}

/** Shares after the proposer agrees to a co-writer's suggested %: the difference comes from (or goes back to) the proposer. */
export function counterShares(shares: ShareLite[], proposerId: string, inviteeId: string, suggested: number): { shares: ShareLite[] } | { error: string } {
  const them = shares.find((s) => s.userId === inviteeId);
  const prop = shares.find((s) => s.userId === proposerId);
  if (!them) return { error: "They're not in this proposal." };
  if (!prop || prop.userId === inviteeId) return { error: "Only a proposer on the split can agree to a different %." };
  const diff = h(suggested) - h(them.pct);
  if (h(prop.pct) - diff <= 0) return { error: `That would leave you with nothing. Your share is ${pctText(prop.pct)}.` };
  const out = shares.map((s) => (s.userId === inviteeId ? { ...s, pct: pct(h(suggested)) } : s.userId === proposerId ? { ...s, pct: pct(h(s.pct) - diff) } : { ...s }));
  const err = checkShares(out);
  return err ? { error: err } : { shares: out };
}

export type ShareChange = { userId: string; from: number | null; to: number | null; roleFrom?: string; roleTo?: string };

/** What changed from one version to the next (people added, removed, or with a different % or role). */
export function diffShares(prev: { userId: string; pct: number; role?: string }[] | null, cur: { userId: string; pct: number; role?: string }[]): ShareChange[] {
  if (!prev) return cur.map((s) => ({ userId: s.userId, from: null, to: Number(s.pct), roleTo: s.role }));
  const out: ShareChange[] = [];
  for (const s of cur) {
    const p = prev.find((x) => x.userId === s.userId);
    if (!p) out.push({ userId: s.userId, from: null, to: Number(s.pct), roleTo: s.role });
    else if (h(p.pct) !== h(s.pct) || (p.role && s.role && p.role !== s.role)) out.push({ userId: s.userId, from: Number(p.pct), to: Number(s.pct), roleFrom: p.role, roleTo: s.role });
  }
  for (const p of prev) if (!cur.some((s) => s.userId === p.userId)) out.push({ userId: p.userId, from: Number(p.pct), to: null, roleFrom: p.role });
  return out;
}

/** "Kofi Mensah 30% → 35%", "Amara Osei joined at 30%", "Tom left (was 10%)", "Maya Okafor 75%" (first version). */
export function describeChange(c: ShareChange, name: string, first = false) {
  if (first) return `${name} ${pctText(c.to ?? 0)}`;
  if (c.from === null) return `${name} joined at ${pctText(c.to ?? 0)}`;
  if (c.to === null) return `${name} removed (was ${pctText(c.from)})`;
  if (h(c.from) === h(c.to)) return `${name}: role changed`;
  return `${name} ${pctText(c.from)} → ${pctText(c.to)}`;
}

export type CsvRow = { line: number; who: string; role: WriterRole; pct: number };

const ROLE_WORDS: Record<string, WriterRole> = { writer: "composer", songwriter: "composer", composer: "composer", lyricist: "lyricist", lyrics: "lyricist", topliner: "topliner", topline: "topliner", arranger: "arranger", producer: "producer", other: "other" };

/** Reads "name, role, share" lines (commas, semicolons or tabs; header and % signs optional). */
export function parseSplitCsv(text: string): { rows: CsvRow[]; errors: string[] } {
  const rows: CsvRow[] = [];
  const errors: string[] = [];
  const lines = String(text ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 25);
  let order = { who: 0, role: 1, pct: 2 };
  lines.forEach((raw, i) => {
    const cells = raw.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const lower = cells.map((c) => c.toLowerCase());
    // A header names the columns and has no numbers in it.
    if (i === 0 && lower.some((c) => /^(name|writer|who|username)$/.test(c)) && !cells.some((c) => /^\d+(\.\d+)?%?$/.test(c))) {
      const at = (re: RegExp, d: number) => { const k = lower.findIndex((c) => re.test(c)); return k >= 0 ? k : d; };
      order = { who: at(/^(name|writer|who|username)$/, 0), role: at(/^role/, 1), pct: at(/^(share|split|pct|percent|%)/, 2) };
      return;
    }
    const who = (cells[order.who] ?? "").slice(0, 80);
    const roleWord = (cells[order.role] ?? "").toLowerCase();
    const num = Number(String(cells[order.pct] ?? "").replace(/%/g, "").trim());
    if (!who) return errors.push(`Line ${i + 1}: add a name.`);
    if (!Number.isFinite(num) || num <= 0 || num > 100) return errors.push(`Line ${i + 1}: “${cells[order.pct] ?? ""}” isn't a share between 0 and 100.`);
    const role = ROLE_WORDS[roleWord] ?? (isWriterRole(roleWord) ? roleWord : "other");
    rows.push({ line: i + 1, who, role, pct: Math.round(num * 100) / 100 });
  });
  if (!rows.length && !errors.length) errors.push("Paste at least one line: name, role, share.");
  const total = rows.reduce((t, r) => t + h(r.pct), 0);
  if (rows.length && total !== 10000) errors.push(`Shares add up to ${pctText(total / 100)}. They must add up to exactly 100%.`);
  return { rows, errors };
}

export type MerchPeriod = { listing_id: string; song_id: string; starts_at: string; ends_at: string | null };
export type SignedSheet = { id: string; song_id: string; locked_at: string; shares: { userId: string; pct: number }[] };

/** The share-period and signed split in force for a merch sale (null = not shared: the seller keeps it). */
export function merchRuleFor(order: { listing_id: string; paid_at: string | null; sellerId: string }, periods: MerchPeriod[], sheets: SignedSheet[]): SignedSheet | null {
  const at = order.paid_at;
  if (!at) return null;
  const p = periods.find((x) => x.listing_id === order.listing_id && x.starts_at <= at && (!x.ends_at || at < x.ends_at));
  if (!p) return null;
  const sheet = sheets.filter((s) => s.song_id === p.song_id && s.locked_at <= at).sort((a, b) => b.locked_at.localeCompare(a.locked_at))[0];
  // No signed split yet, or the seller isn't on it: nothing is shared.
  if (!sheet || !sheet.shares.some((s) => s.userId === order.sellerId)) return null;
  return sheet;
}
