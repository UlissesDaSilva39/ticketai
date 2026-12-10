// Honest prices: a listing can't advertise a price nobody can actually pay
// (UK DMCC Act 2024: misleading "From" prices and bait pricing are unfair practices).
// Plain module: no imports, safe on the server and in the browser.

const CLAIM = /\b(from|only|just|starting at|starts at|as low as|as little as|now|for)\s*£\s?(\d{1,6}(?:[.,]\d{1,2})?)/gi;

/** Prices (in pence) the text advertises with words like "from £15", "only £9.99", "as low as £5". */
export function claimedPrices(text: string): { word: string; pence: number; raw: string }[] {
  const out: { word: string; pence: number; raw: string }[] = [];
  for (const m of String(text ?? "").matchAll(CLAIM)) {
    const pence = Math.round(Number(m[2].replace(",", ".")) * 100);
    if (Number.isFinite(pence)) out.push({ word: m[1].toLowerCase(), pence, raw: m[0].trim() });
  }
  return out;
}

const money = (p: number) => `£${(p / 100).toFixed(2)}`;

/**
 * Returns a message when a title or description advertises a lower price than the lowest
 * price a buyer can actually pay (lowestPence, fees included). null when it's fine.
 */
export function misleadingPriceClaim(texts: (string | null | undefined)[], lowestPence: number | null): string | null {
  if (lowestPence === null || !Number.isFinite(lowestPence)) return null;
  for (const t of texts) {
    if (!t) continue;
    const low = claimedPrices(t).find((c) => c.pence < lowestPence);
    if (low) return `Your listing says "${low.raw}", but the lowest price anyone can pay is ${money(lowestPence)}. Please change it so buyers see the real price (UK consumer law).`;
  }
  return null;
}
