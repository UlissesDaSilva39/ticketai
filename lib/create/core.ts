// Create content: pure rules (browser, server and tests).

export type Template = "finished" | "stems" | "drop" | "out_now" | "milestone" | "collab";
export type Place = "grid" | "instagram" | "tiktok" | "x";
export const PLACES: { id: Place; label: string; max: number }[] = [
  { id: "grid", label: "GRID", max: 2000 },
  { id: "instagram", label: "Instagram", max: 2200 },
  { id: "tiktok", label: "TikTok", max: 2200 },
  { id: "x", label: "X", max: 280 },
];
export const TEMPLATES: { id: Template; label: string; hint: string; kicker: string }[] = [
  { id: "finished", label: "Just finished", hint: "A track whose split is signed", kicker: "Just finished" },
  { id: "stems", label: "Behind the stems", hint: "One part, on its own", kicker: "Behind the stems" },
  { id: "drop", label: "New drop", hint: "Merch, a beat or a pack", kicker: "New drop" },
  { id: "out_now", label: "Out now", hint: "A release, with your GRID Link", kicker: "Out now" },
  { id: "milestone", label: "Milestone", hint: "First sale, 100 followers…", kicker: "Milestone" },
  { id: "collab", label: "Collab call", hint: "Looking for a vocalist…", kicker: "Collab call" },
];
export const isTemplate = (v: unknown): v is Template => TEMPLATES.some((t) => t.id === v);
export const CLIP_LENGTHS = [15, 20, 30] as const;
export const DAILY_SHARES = 10;
export const DAILY_CAPTIONS = 20;

export type Facts = {
  template: Template;
  title: string;
  artist: string;
  collaborators: { name: string; handles: Partial<Record<"instagram" | "tiktok" | "x", string>> }[];
  bpm?: number | null;
  key?: string | null;
  genre?: string | null;
  part?: string | null;
  price?: string | null;
  milestone?: string | null;
  looking?: string | null;
  gridLink?: string | null;
};

const hashtag = (s: string | null | undefined) => (s ? `#${s.toLowerCase().replace(/[^a-z0-9]+/g, "")}` : "");
const specs = (f: Facts) => [f.bpm ? `${f.bpm} BPM` : null, f.key || null].filter(Boolean).join(", ");

/** Names for a place: an @handle only when the collaborator allowed tagging and has one there. */
export function credit(f: Facts, place: Place) {
  const who = f.collaborators.map((c) => {
    const h = place === "grid" ? null : c.handles[place];
    return h ? `@${h}` : c.name;
  });
  if (!who.length) return "";
  return who.length === 1 ? who[0] : `${who.slice(0, -1).join(", ")} and ${who[who.length - 1]}`;
}

/** Captions without AI (also the fallback when AI is off or busy). Never claims facts GRID doesn't have. */
export function plainCaptions(f: Facts): Record<Place, string> {
  const out = {} as Record<Place, string>;
  for (const p of PLACES) {
    const withWho = credit(f, p.id);
    const s = specs(f);
    const link = p.id === "grid" ? "" : p.id === "x" ? "" : " Link in bio.";
    let text = "";
    switch (f.template) {
      case "finished":
        text = `Just finished “${f.title}”${withWho ? ` with ${withWho}` : ""}.${s ? ` ${s}.` : ""} Made in the GRID Compose Room. Coming soon.${link}`;
        break;
      case "stems":
        text = `Behind the stems of “${f.title}”: the ${String(f.part ?? "part").toLowerCase()} on its own.${s ? ` ${s}.` : ""}${withWho ? ` With ${withWho}.` : ""}`;
        break;
      case "drop":
        text = `New drop: ${f.title}${f.price ? `, ${f.price}` : ""}. Out now on GRID.${link}`;
        break;
      case "out_now":
        text = `“${f.title}” is out now${withWho ? ` with ${withWho}` : ""}.${link}`;
        break;
      case "milestone":
        text = `${f.milestone ?? "A milestone"} on GRID. Thank you to everyone listening and supporting.`;
        break;
      case "collab":
        text = `Looking for ${f.looking || "a collaborator"} for “${f.title}”.${s ? ` ${s}.` : ""} Message me on GRID.`;
        break;
    }
    const tags = p.id === "x" || p.id === "grid" ? "" : ["", hashtag(f.genre), "#newmusic", p.id === "tiktok" ? "#musicproducer" : ""].filter(Boolean).join(" ");
    out[p.id] = fit(`${text}${tags ? `\n\n${tags.trim()}` : ""}`, p.max);
  }
  return out;
}

/** Trims to a place's limit at a word boundary. */
export function fit(text: string, max: number) {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).trimEnd()}…`;
}

/** X's compose page with the caption filled in (the creator posts it themselves). */
export const xIntent = (text: string) => `https://x.com/intent/post?text=${encodeURIComponent(fit(text, 280))}`;

/** The loudest stretch of a track: start time (seconds) of the window with the most energy. */
export function bestWindow(levels: number[], secondsPerLevel: number, windowSeconds: number) {
  const w = Math.max(1, Math.round(windowSeconds / secondsPerLevel));
  if (levels.length <= w) return 0;
  // Sum of each window; among the loudest (within 1%), take the middle one so the loud part sits in the centre.
  const sums: number[] = [];
  let sum = 0;
  for (let i = 0; i < w; i++) sum += levels[i];
  sums.push(sum);
  for (let i = w; i < levels.length; i++) {
    sum += levels[i] - levels[i - w];
    sums.push(sum);
  }
  const best = Math.max(...sums);
  const top = sums.map((v, i) => (v >= best * 0.99 ? i : -1)).filter((i) => i >= 0);
  const at = top[Math.floor((top.length - 1) / 2)];
  return Math.round(at * secondsPerLevel * 10) / 10;
}

/** Milestones worth celebrating (only reached ones that haven't been shown yet). */
export function milestones(stats: { sales: number; followers: number }, seen: Set<string>) {
  const out: { key: string; label: string }[] = [];
  for (const n of [1, 10, 50, 100]) if (stats.sales >= n) out.push({ key: `sales_${n}`, label: n === 1 ? "My first sale" : `${n} sales` });
  for (const n of [100, 500, 1000]) if (stats.followers >= n) out.push({ key: `followers_${n}`, label: `${n.toLocaleString("en-GB")} followers` });
  // Only the biggest new one of each kind is worth sharing.
  const top = (prefix: string) => out.filter((m) => m.key.startsWith(prefix) && !seen.has(m.key)).pop();
  return [top("sales_"), top("followers_")].filter((m): m is { key: string; label: string } => !!m);
}
