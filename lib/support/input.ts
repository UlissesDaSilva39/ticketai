// Shared validation for the public GRID Support endpoints.
import { createHash, randomBytes } from "crypto";
import type { ChatTurn } from "./claude";

export const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;

/** Trims, caps the length and strips control characters (keeps new lines). */
export const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "";

/** The last few chat turns, cleaned. Must start with the customer and alternate. */
export function readHistory(v: unknown, maxTurns = 12): ChatTurn[] {
  if (!Array.isArray(v)) return [];
  const turns: ChatTurn[] = [];
  for (const t of v.slice(-maxTurns)) {
    const role = t?.role === "assistant" ? "assistant" : t?.role === "user" ? "user" : null;
    const content = clean(t?.content, 1500);
    if (!role || !content) continue;
    if (turns.length === 0 && role !== "user") continue;
    if (turns.length && turns[turns.length - 1].role === role) turns[turns.length - 1] = { role, content };
    else turns.push({ role, content });
  }
  return turns;
}

export const hashIp = (ip: string) => createHash("sha256").update(`${process.env.SUPABASE_SERVICE_ROLE_KEY ?? "grid"}:${ip}`).digest("hex").slice(0, 32);

/** Short reference customers can quote, e.g. GRID-7K3QX9. */
export const newRef = () => {
  const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return "GRID-" + [...randomBytes(6)].map((b) => abc[b % abc.length]).join("");
};

/** Bots fill hidden fields and post instantly. */
export const looksLikeBot = (b: { website?: unknown; startedAt?: unknown }) =>
  !!clean(b.website, 200) || typeof b.startedAt !== "number" || Date.now() - b.startedAt < 1000;
