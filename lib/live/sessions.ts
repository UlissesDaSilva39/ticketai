// GRID Sessions: professional formats on top of GRID LIVE.
// Pure (unit-tested): shared by the browser and the server.
import type { LiveCategory } from "./catalog";

export const SESSION_FORMATS = [
  { id: "studio", label: "Studio session", noun: "studio session", short: "Studio sessions", blurb: "Make a track live and explain every step.", category: "studio" },
  { id: "masterclass", label: "Masterclass", noun: "masterclass", short: "Masterclasses", blurb: "Teach a skill: mixing, writing, DJing, the business.", category: "other" },
  { id: "qa", label: "Q&A", noun: "Q&A", short: "Q&A", blurb: "Answer the questions your audience votes up.", category: "q-and-a" },
  { id: "anr", label: "A&R listening", noun: "A&R listening session", short: "A&R listening", blurb: "Play artists' tracks and give honest feedback live.", category: "listening-party" },
  { id: "panel", label: "Panel", noun: "panel", short: "Panels & talks", blurb: "A conversation between industry people.", category: "other" },
] as const satisfies readonly { id: string; label: string; noun: string; short: string; blurb: string; category: LiveCategory }[];
export type SessionFormat = (typeof SESSION_FORMATS)[number]["id"];
export const isSessionFormat = (v: unknown): v is SessionFormat => SESSION_FORMATS.some((f) => f.id === v);
export const sessionFormatLabel = (id: string | null | undefined) => SESSION_FORMATS.find((f) => f.id === id)?.label ?? null;

/** "Tip the host" amounts. Each one is an existing GRID LIVE gift (1 coin = 1p). */
export const TIPS = [
  { pounds: 1, giftId: "headphones", coins: 100 },
  { pounds: 3, giftId: "vinyl", coins: 300 },
  { pounds: 5, giftId: "encore", coins: 500 },
  { pounds: 10, giftId: "headliner", coins: 1000 },
] as const;

export const QUESTION_MIN = 3;
export const QUESTION_MAX = 280;

/** Tidies a question; null when it's too short. */
export function cleanQuestion(v: unknown): string | null {
  const t = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, QUESTION_MAX);
  return t.length >= QUESTION_MIN ? t : null;
}

export type Question = { id: string; body: string; votes: number; answered: boolean; mine: boolean; voted: boolean; name: string; at: string; priority?: boolean };

/** Unanswered first (paid priority questions on top, oldest first; then most votes, then oldest), answered ones last. */
export function rankQuestions<T extends { votes: number; answered: boolean; at: string; priority?: boolean }>(qs: T[]): T[] {
  return [...qs].sort((a, b) => {
    if (a.answered !== b.answered) return a.answered ? 1 : -1;
    if (!a.answered) {
      if (!!a.priority !== !!b.priority) return a.priority ? -1 : 1;
      if (a.priority) return a.at.localeCompare(b.at); // paid questions: first come, first answered
    }
    return b.votes - a.votes || a.at.localeCompare(b.at);
  });
}

/** "Tue 18:00", "Today 18:00", "Tomorrow 18:00" in UK time. */
export function sessionWhen(iso: string | null, now = Date.now()): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const tz = "Europe/London";
  const day = (x: Date) => x.toLocaleDateString("en-GB", { timeZone: tz });
  const time = d.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  if (day(d) === day(new Date(now))) return `Today ${time}`;
  if (day(d) === day(new Date(now + 86400000))) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" })} ${time}`;
}

/** The feed post written for a new session when the host leaves the text empty. */
export function defaultSessionPost(format: SessionFormat, title: string, when: string | null): string {
  const noun = SESSION_FORMATS.find((f) => f.id === format)!.noun;
  if (!when) return `I'm live now: ${title}. Come and ask your questions.`;
  const at = when.startsWith("Today") || when.startsWith("Tomorrow") ? when.toLowerCase() : `on ${when}`;
  return `New ${noun} ${at}: ${title}. Tap Remind me so you don't miss it.`;
}
