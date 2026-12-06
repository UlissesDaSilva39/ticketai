// GRID Remix: shared (client-safe) rules and the Remix Licence template.
// Template only, not legal advice: have a music lawyer review it before relying on it.

export const REMIX_TERMS_VERSION = "GRID-RMX-1.0";
export const REMIX_BUCKET = "remix-files";
export const STEMS_MIN = 100, STEMS_MAX = 50_000; // £1 to £500 (0 = free stems)
export const PCT_MIN = 10, PCT_MAX = 90;

export const gbpWhole = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
export const stemsLabel = (p: number) => (p > 0 ? `Stems ${gbpWhole(p)}` : "Free stems");
export const splitLabel = (artistPct: number) => `artist / remixer ${artistPct} / ${100 - artistPct}`;

export type RemixTermsInput = {
  trackTitle: string;
  artistName: string;
  licensorName: string;
  remixerName: string;
  stemsPricePence: number;
  artistPct: number;
  date: string;
};

export function remixTerms(a: RemixTermsInput): string {
  const price = a.stemsPricePence > 0 ? gbpWhole(a.stemsPricePence) : "free of charge";
  const r = 100 - a.artistPct;
  return [
    `GRID REMIX LICENCE (${REMIX_TERMS_VERSION})`,
    ``,
    `Track: "${a.trackTitle}" by ${a.artistName}`,
    `Licensor (original artist): ${a.licensorName}`,
    `Remixer: ${a.remixerName}`,
    `Date: ${a.date}`,
    `Stems fee: ${price}`,
    ``,
    `1. Stems. The Licensor gives the Remixer the stems of the Track (the "Stems") for the sole purpose of making remixes of the Track.`,
    `2. Remixes. The Remixer may make as many remixes of the Track as they like using the Stems. Each remix stays private until it is approved.`,
    `3. Approval. The Remixer may submit remixes on GRID for the Licensor to approve. The Licensor may approve or decline any remix at their sole discretion. An approved remix is an "Official Remix".`,
    `4. Release. The Remixer must not release, sell, stream, upload or distribute any remix, or the Stems, outside GRID without the Licensor's written approval. Private sharing for feedback is allowed.`,
    `5. Official Remixes on GRID. Each Official Remix may be offered for licence on GRID Licensing under the GRID Standard Music Licence, managed by the Licensor. Income from each licence sold, after GRID's fee, is split automatically: Licensor ${a.artistPct}%, Remixer ${r}%.`,
    `6. Ownership. The Licensor keeps all rights in the Track and the Stems. The Remixer's own new material in an Official Remix is licensed to the Licensor on the terms above for as long as the Official Remix is on GRID. The Remixer will be credited as "${a.remixerName} Remix" (or the title they choose).`,
    `7. Originality. The Remixer confirms their remix contains no third-party material (including samples) that is not cleared, other than the Stems.`,
    `8. Declined remixes. A declined remix must not be released anywhere while it uses the Stems.`,
    `9. Refunds. Stems are delivered digitally straight after payment, so the stems fee is not refundable once downloaded, except where the law requires.`,
    `10. Law. These terms are governed by the laws of England and Wales. The parties accept them electronically on GRID; GRID stores the accepted text, its SHA-256 fingerprint, the date and the Remixer's typed name.`,
  ].join("\n");
}

/** Whole pence: the artist gets artist_pct, the remixer the rest; rounding pennies go to the artist. */
export function remixSplit(amount: number, artistPct: number): { artist: number; remixer: number } {
  const remixer = Math.floor((amount * (100 - artistPct)) / 100);
  return { artist: amount - remixer, remixer };
}
