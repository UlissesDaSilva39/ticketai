// Royalty statements: reads CSV exports from distributors (DistroKid, TuneCore,
// CD Baby, Amuse) and collecting societies (PRS, PPL) into one simple shape.
// Pure functions (browser + server), unit-tested. The server always re-parses
// the file itself; it never trusts numbers worked out in the browser.

export const SOURCES = {
  distrokid: { name: "DistroKid", category: "streaming" },
  tunecore: { name: "TuneCore", category: "streaming" },
  cdbaby: { name: "CD Baby", category: "streaming" },
  amuse: { name: "Amuse", category: "streaming" },
  prs: { name: "PRS for Music", category: "songwriting" },
  ppl: { name: "PPL", category: "performance" },
  other: { name: "Other", category: "other" },
} as const;
export type SourceId = keyof typeof SOURCES;
export const isSource = (v: unknown): v is SourceId => typeof v === "string" && v in SOURCES;

export const CATEGORIES = {
  streaming: "Streaming & downloads",
  songwriting: "Songwriting (PRS)",
  performance: "Performer (PPL)",
  grid: "GRID sales & licences",
  other: "Other",
} as const;
export type Category = keyof typeof CATEGORIES;

/** Approximate rates to pounds, shown to the member and editable before importing. */
export const DEFAULT_FX: Record<string, number> = { GBP: 1, USD: 0.79, EUR: 0.85, CAD: 0.57, AUD: 0.52 };

export type Mapping = { title: string; amount: string; period?: string; store?: string; isrc?: string; country?: string; quantity?: string; currency?: string };
export type Line = { period: string; title: string; isrc: string | null; store: string | null; country: string | null; quantity: number | null; amount: number; currency: string; amount_gbp: number };

/** CSV with quotes, doubled quotes, new lines inside quotes, BOM, and comma / semicolon / tab separators. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, "");
  const firstLine = t.slice(0, t.search(/\r?\n/) >>> 0 || t.length);
  const sep = [",", ";", "\t"].map((s) => [s, firstLine.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9#]+/g, " ").trim();

/** Which service a statement came from, from its column names. */
export function detectSource(headers: string[]): SourceId {
  const h = headers.map(norm).join("|");
  if (h.includes("team percentage") || (h.includes("earnings usd") && h.includes("sale month"))) return "distrokid";
  if (h.includes("tc song id") || (h.includes("sales period") && h.includes("total earned"))) return "tunecore";
  if (h.includes("cd baby") || h.includes("subscription earnings")) return "cdbaby";
  if (h.includes("amuse")) return "amuse";
  if (h.includes("tunecode") || h.includes("work title") || h.includes("prs")) return "prs";
  if (h.includes("ppl") || (h.includes("recording title") && h.includes("isrc"))) return "ppl";
  return "other";
}

// Column names each field may have, most specific first.
const FIELDS: Record<keyof Mapping, RegExp[]> = {
  amount: [/^earnings( usd| gbp| eur)?$/, /^total earned$/, /^net (amount|royalty|royalties|revenue|earnings|payable)/, /^(royalty|royalties)( amount)?( gbp| usd)?$/, /^amount( gbp| usd| eur)?$/, /^net sales$/, /^net$/, /earnings|royalt|payable|amount/],
  title: [/^(song|track|work|recording) title$/, /^title$/, /^(song|track|work|recording)( name)?$/, /^release title$/, /title/],
  period: [/^sale month$/, /^sales period$/, /^(statement |royalty |reporting )?period$/, /^(distribution|month)( date)?$/, /^reporting date$/, /^date$/, /month|period|distribution/],
  store: [/^store( name)?$/, /^(service|platform|dsp|retailer|channel|source)$/, /store|service|platform|source|society/],
  isrc: [/^(optional )?isrc$/, /isrc/],
  country: [/^country( of sale)?$/, /^territory$/, /country|territory/],
  quantity: [/^quantity$/, /^# units sold$/, /^units( sold)?$/, /^(streams|plays|performances)$/, /units|streams|quantity|plays/],
  currency: [/^currency$/, /currency/],
};

/** Best guess at which column holds what. Any field may be missing ("" or undefined). */
export function guessMapping(headers: string[]): Partial<Mapping> {
  const used = new Set<string>();
  const out: Partial<Mapping> = {};
  for (const key of ["amount", "title", "isrc", "period", "store", "country", "quantity", "currency"] as (keyof Mapping)[]) {
    for (const re of FIELDS[key]) {
      const hit = headers.find((h) => !used.has(h) && re.test(norm(h)) && !(key === "amount" && /rate|price|percent|withheld|currency/.test(norm(h))) && !(key === "title" && /album|label|artist/.test(norm(h)) && !/release title/.test(norm(h))));
      if (hit) {
        out[key] = hit;
        used.add(hit);
        break;
      }
    }
  }
  return out;
}

/** "Earnings (USD)" → "USD". */
export function currencyFromHeader(h: string | undefined): string | null {
  const m = h?.match(/\b(USD|GBP|EUR|CAD|AUD)\b/i);
  return m ? m[1].toUpperCase() : null;
}

/** "$1,234.56", "£0.0042", "(1.00)", "1.234,56", "-0.5" → number (NaN if not a number). */
export function parseAmount(raw: string): number {
  let s = (raw ?? "").trim();
  if (!s) return NaN;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/^[^\d-]+/, ""));
  s = s.replace(/[()\s£$€]|[A-Z]{3}/gi, "").replace(/^-/, "");
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d+,\d{1,6}$/.test(s)) s = s.replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : NaN;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ym = (y: number, m: number) => (y >= 1990 && y <= 2100 && m >= 1 && m <= 12 ? `${y}-${String(m).padStart(2, "0")}-01` : null);

/** Any common period format → the first day of that month ("2026-10-01"), or null. */
export function parsePeriod(raw: string | undefined): string | null {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?/);
  if (m) return ym(+m[1], +m[2]);
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return ym(+m[3], +m[2]); // UK day/month/year
  m = s.match(/^(\d{1,2})[-/](\d{4})$/);
  if (m) return ym(+m[2], +m[1]);
  m = s.match(/([a-z]{3})[a-z]*[\s,-]+(\d{4})/);
  if (m && MONTHS.includes(m[1])) return ym(+m[2], MONTHS.indexOf(m[1]) + 1);
  m = s.match(/q([1-4])\s*(\d{4})|(\d{4})\s*q([1-4])/);
  if (m) return ym(+(m[2] ?? m[3]), (+(m[1] ?? m[4]) - 1) * 3 + 1);
  return null;
}

export const MAX_LINES = 50000;

/**
 * Turns a parsed CSV into statement lines. Amounts are converted to pounds with
 * `fx` (currency → GBP rate). Rows without a valid amount are skipped and counted.
 */
export function toLines(rows: string[][], mapping: Mapping, opts: { fx?: Record<string, number>; defaultCurrency?: string; fallbackPeriod?: string } = {}) {
  const [headers, ...body] = rows;
  const col = (name?: string) => (name ? headers.indexOf(name) : -1);
  const c = { title: col(mapping.title), amount: col(mapping.amount), period: col(mapping.period), store: col(mapping.store), isrc: col(mapping.isrc), country: col(mapping.country), quantity: col(mapping.quantity), currency: col(mapping.currency) };
  if (c.title < 0 || c.amount < 0) throw new Error("Choose which columns hold the track title and the amount.");
  const fx = { ...DEFAULT_FX, ...(opts.fx ?? {}) };
  const headerCur = currencyFromHeader(mapping.amount) ?? (opts.defaultCurrency || "GBP").toUpperCase();
  const lines: Line[] = [];
  let skipped = 0;
  const missingRates = new Set<string>();
  for (const r of body.slice(0, MAX_LINES)) {
    const amount = parseAmount(r[c.amount] ?? "");
    const title = (r[c.title] ?? "").slice(0, 200);
    const period = (c.period >= 0 ? parsePeriod(r[c.period]) : null) ?? opts.fallbackPeriod ?? null;
    if (!Number.isFinite(amount) || !title || !period) {
      skipped++;
      continue;
    }
    const currency = ((c.currency >= 0 && /^[A-Za-z]{3}$/.test(r[c.currency] ?? "") ? r[c.currency] : headerCur) as string).toUpperCase();
    const rate = fx[currency];
    if (!rate) {
      missingRates.add(currency);
      skipped++;
      continue;
    }
    const qty = c.quantity >= 0 ? parseAmount(r[c.quantity] ?? "") : NaN;
    const isrc = c.isrc >= 0 ? (r[c.isrc] ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12) || null : null;
    lines.push({
      period,
      title,
      isrc,
      store: c.store >= 0 ? (r[c.store] ?? "").slice(0, 80) || null : null,
      country: c.country >= 0 ? (r[c.country] ?? "").slice(0, 60) || null : null,
      quantity: Number.isFinite(qty) ? Math.round(qty) : null,
      amount,
      currency,
      amount_gbp: Math.round(amount * rate * 1e6) / 1e6,
    });
  }
  const periods = lines.map((l) => l.period).sort();
  const currencies = [...new Set(lines.map((l) => l.currency))];
  return { lines, skipped, truncated: body.length > MAX_LINES, missingRates: [...missingRates], total_gbp: lines.reduce((s, l) => s + l.amount_gbp, 0), period_start: periods[0] ?? null, period_end: periods.at(-1) ?? null, currencies };
}

/** Full read of a statement file: rows, detected source, mapping and lines. */
export function readStatement(text: string, opts: { source?: SourceId; mapping?: Mapping; fx?: Record<string, number>; fallbackPeriod?: string } = {}) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error("This file has no rows. Please export your statement as a CSV file.");
  const headers = rows[0];
  const source = opts.source ?? detectSource(headers);
  const guessed = guessMapping(headers);
  const mapping = (opts.mapping ?? guessed) as Mapping;
  return { headers, source, guessed, mapping, ...toLines(rows, mapping, { fx: opts.fx, fallbackPeriod: opts.fallbackPeriod }) };
}

/** Simplified track name for matching the same song across statements. */
export const songKey = (t: string) => t.toLowerCase().replace(/\(.*?\)|\[.*?\]|feat\.?.*$|ft\.?.*$|- .*(remix|edit|version|mix).*$/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export type MissingItem = { id: string; title: string; detail: string; href: string };

/** "Money you may be missing": gaps between distributor, PRS, PPL and split sheets. */
export function missingMoney(o: { sources: Set<string>; distributorTracks: string[]; prsTracks: string[]; splitTitles: string[] }): MissingItem[] {
  const out: MissingItem[] = [];
  const hasDistributor = ["distrokid", "tunecore", "cdbaby", "amuse"].some((s) => o.sources.has(s));
  if (!hasDistributor) return out;
  const prs = new Set(o.prsTracks.map(songKey));
  const splits = new Set(o.splitTitles.map(songKey));
  const songs = [...new Map(o.distributorTracks.map((t) => [songKey(t), t])).entries()].filter(([k]) => k);
  if (!o.sources.has("prs")) out.push({ id: "prs", title: "No PRS statement yet", detail: "If you write your songs, PRS collects songwriting royalties every time they're streamed, played on radio or performed. Join PRS and register your songs, then import your PRS statement here.", href: "https://www.prsformusic.com/join" });
  else {
    const notAtPrs = songs.filter(([k]) => !prs.has(k)).map(([, t]) => t);
    if (notAtPrs.length) out.push({ id: "prs-works", title: `${notAtPrs.length} ${notAtPrs.length === 1 ? "song earns" : "songs earn"} streaming money but ${notAtPrs.length === 1 ? "isn't" : "aren't"} on your PRS statement`, detail: `Check ${notAtPrs.slice(0, 3).map((t) => `“${t}”`).join(", ")}${notAtPrs.length > 3 ? " and others" : ""} are registered as works with PRS, so you collect the songwriting side too.`, href: "https://www.prsformusic.com/" });
  }
  if (!o.sources.has("ppl")) out.push({ id: "ppl", title: "No PPL statement yet", detail: "If you perform on your recordings or own them, PPL pays you when they're played on radio, TV and in public places like bars and gyms. Registering is free.", href: "https://www.ppluk.com/" });
  const noSplit = songs.filter(([k]) => !splits.has(k)).map(([, t]) => t);
  if (noSplit.length) out.push({ id: "splits", title: `${noSplit.length} ${noSplit.length === 1 ? "song has" : "songs have"} no split sheet`, detail: `Agree who owns what on ${noSplit.slice(0, 3).map((t) => `“${t}”`).join(", ")}${noSplit.length > 3 ? " and others" : ""} so royalties are shared fairly and nobody's money gets held up.`, href: "/splits/new" });
  return out;
}
