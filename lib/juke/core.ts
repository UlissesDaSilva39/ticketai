// JUKE: GRID's recommendations. Pure scoring with plain-English reasons
// ("Why am I seeing this?"), unit-tested. No hidden signals: every point of
// score comes with a reason the member can read.

export const JUKE_GENRES = [
  { id: "house", label: "House", kw: ["house", "deep house", "tech house", "afro house"] },
  { id: "techno", label: "Techno", kw: ["techno", "hard techno", "industrial"] },
  { id: "dnb", label: "Drum & Bass", kw: ["drum & bass", "drum and bass", "dnb", "d&b", "jungle", "liquid"] },
  { id: "garage", label: "UK Garage", kw: ["garage", "ukg", "2-step", "2 step", "speed garage"] },
  { id: "grime", label: "Grime & Drill", kw: ["grime", "drill"] },
  { id: "hiphop", label: "Hip-Hop", kw: ["hip hop", "hip-hop", "rap", "boom bap", "trap"] },
  { id: "rnb", label: "R&B & Soul", kw: ["r&b", "rnb", "soul", "neo soul"] },
  { id: "afro", label: "Afrobeats & Amapiano", kw: ["afrobeats", "afrobeat", "amapiano", "afroswing", "afro"] },
  { id: "jazz", label: "Jazz", kw: ["jazz", "nu jazz", "big band"] },
  { id: "indie", label: "Indie & Rock", kw: ["indie", "rock", "punk", "alternative", "guitar band"] },
  { id: "pop", label: "Pop", kw: ["pop", "k-pop", "singer-songwriter"] },
  { id: "electronic", label: "Electronic", kw: ["electronic", "edm", "electro", "synth", "dance music"] },
  { id: "ambient", label: "Ambient & Lo-fi", kw: ["ambient", "lo-fi", "lofi", "downtempo", "chillout"] },
  { id: "reggae", label: "Reggae & Dancehall", kw: ["reggae", "dancehall", "dub", "soca"] },
  { id: "disco", label: "Disco & Funk", kw: ["disco", "funk", "boogie", "nu-disco"] },
  { id: "gospel", label: "Gospel", kw: ["gospel", "worship", "choir"] },
  { id: "classical", label: "Classical", kw: ["classical", "orchestra", "orchestral", "opera", "string quartet"] },
  { id: "latin", label: "Latin", kw: ["latin", "reggaeton", "salsa", "bachata"] },
] as const;
export type GenreId = (typeof JUKE_GENRES)[number]["id"];
export const genreLabel = (id: string) => JUKE_GENRES.find((g) => g.id === id)?.label ?? id;

export const MOODS = [
  { id: "late_night", label: "Late night", genres: ["techno", "house", "dnb", "electronic"] },
  { id: "chill", label: "Chill", genres: ["ambient", "jazz", "rnb", "reggae"] },
  { id: "hype", label: "High energy", genres: ["dnb", "grime", "hiphop", "garage", "techno"] },
  { id: "soulful", label: "Soulful", genres: ["rnb", "gospel", "jazz", "afro", "disco"] },
  { id: "dance", label: "Dance all night", genres: ["house", "disco", "afro", "garage", "latin"] },
  { id: "live", label: "Live & loud", genres: ["indie", "pop", "jazz", "classical"] },
] as const;
export const moodGenres = (ids: string[]) => [...new Set(MOODS.filter((m) => ids.includes(m.id)).flatMap((m) => [...m.genres]))];

/** Genres mentioned in some text (title, description, profile genre…). */
export function genresIn(...texts: (string | null | undefined)[]): GenreId[] {
  const t = ` ${texts.filter(Boolean).join(" ").toLowerCase()} `;
  const esc = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return JUKE_GENRES.filter((g) => g.kw.some((k) => new RegExp(`(^|[^a-z])${esc(k)}([^a-z]|$)`).test(t))).map((g) => g.id);
}

export type Taste = {
  genres: string[];             // liked (saved + profile + more-like-this)
  city: string | null;
  following: Set<string>;       // member ids I follow
  dislikedGenres: Map<string, number>; // genre → number of "not for me"
  dislikedSources: Set<string>; // organisers/sellers marked "not for me"
  likedSources: Set<string>;    // organisers/sellers marked "more like this"
};

export type Candidate = {
  type: "event" | "person" | "listing";
  id: string;
  genres: string[];
  city: string | null;
  sourceId: string | null;      // organiser / seller / the person
  friendsInvolved: number;      // people I follow going / following them
  popularity: number;           // interest count, followers, sales…
  createdAt: string | null;
  startsAt?: string | null;
  openTo?: boolean;             // person open to collabs/bookings
};

export type Scored = { score: number; reasons: string[] };

/** Score one item for one member. Returns the reasons that added to the score. */
export function scoreItem(c: Candidate, t: Taste, now = Date.now()): Scored {
  let score = 0;
  const reasons: string[] = [];
  const liked = c.genres.filter((g) => t.genres.includes(g));
  if (liked.length) { score += 30 + 5 * (liked.length - 1); reasons.push(`You like ${liked.slice(0, 2).map(genreLabel).join(" and ")}`); }
  if (t.city && c.city && c.city.toLowerCase().includes(t.city.toLowerCase())) { score += 20; reasons.push(c.type === "person" ? `Also in ${t.city}` : `In ${t.city}`); }
  if (c.sourceId && t.following.has(c.sourceId) && c.type !== "person") { score += 25; reasons.push(c.type === "event" ? "From an organiser you follow" : "From someone you follow"); }
  if (c.sourceId && t.likedSources.has(c.sourceId)) { score += 15; reasons.push("You asked for more like this"); }
  if (c.friendsInvolved > 0) { score += Math.min(30, 10 * c.friendsInvolved); reasons.push(c.type === "person" ? `Followed by ${c.friendsInvolved} ${c.friendsInvolved === 1 ? "person" : "people"} you follow` : `${c.friendsInvolved} ${c.friendsInvolved === 1 ? "person" : "people"} you follow ${c.friendsInvolved === 1 ? "is" : "are"} going`); }
  if (c.openTo) { score += 5; reasons.push("Open to collabs or bookings"); }
  if (c.popularity > 0) { score += Math.min(15, Math.round(Math.log2(1 + c.popularity) * 3)); if (c.popularity >= 10) reasons.push("Popular on GRID"); }
  if (c.startsAt) {
    const days = (new Date(c.startsAt).getTime() - now) / 86400000;
    if (days >= 0 && days <= 7) { score += 10; reasons.push(days < 1 ? "Happening today" : "This week"); }
  }
  if (c.createdAt && now - new Date(c.createdAt).getTime() < 7 * 86400000) { score += 5; reasons.push("New this week"); }
  // "Not for me" pushes similar things down (never hidden completely, unless the item itself was hidden).
  const penalty = c.genres.reduce((a, g) => a + (t.dislikedGenres.get(g) ?? 0) * 12, 0) + (c.sourceId && t.dislikedSources.has(c.sourceId) ? 40 : 0);
  score -= penalty;
  return { score, reasons: reasons.length ? reasons : ["Something new to try"] };
}

/** Rank candidates; mixes types so one kind doesn't fill the page. */
export function rank<T extends Candidate>(items: T[], t: Taste, opts: { limit?: number; mood?: string[]; genre?: string | null } = {}, now = Date.now()) {
  const focus = opts.genre ? [opts.genre] : opts.mood?.length ? moodGenres(opts.mood) : null;
  const scored = items
    .filter((c) => !focus || c.genres.some((g) => focus.includes(g)))
    .map((c) => ({ item: c, ...scoreItem(c, t, now) }))
    .sort((a, b) => b.score - a.score);
  // Light interleave: at most 3 of the same type in a row.
  const out: typeof scored = [];
  const rest = [...scored];
  while (rest.length && out.length < (opts.limit ?? 30)) {
    const last3 = out.slice(-3).map((x) => x.item.type);
    const i = last3.length === 3 && last3.every((x) => x === last3[0]) ? rest.findIndex((x) => x.item.type !== last3[0]) : 0;
    out.push(rest.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}
