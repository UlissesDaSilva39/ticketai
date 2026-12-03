import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { aiEnabled, askClaude } from "@/lib/support/claude";
import { keywordAnswer, knowledgeById } from "@/lib/support/knowledge";
import { readHistory } from "@/lib/support/input";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const NO_ANSWER = "I don't have verified information about that. A member of the GRID team can help: choose “Talk to a person” and we'll reply by email.";

// POST /api/support/chat: Remi answers a question from GRID's help and policies.
// Body: { messages: [{ role: "user" | "assistant", content }] }
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!(await rateLimitShared(`support-chat:${ip}`, 20, 10 * 60 * 1000)).ok) {
    return NextResponse.json({ error: "You've asked a lot of questions in a short time. Please wait a few minutes, or choose “Talk to a person”." }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  const history = readHistory(body.messages);
  if (!history.length || history[history.length - 1].role !== "user") {
    return NextResponse.json({ error: "Please type a question." }, { status: 400 });
  }
  const question = history[history.length - 1].content;

  const withSources = (answer: string, ids: string[], suggest: "none" | "person" | "call") => {
    const sources = [...new Set(ids)].map(knowledgeById).filter(Boolean).slice(0, 3).map((k) => ({ id: k!.id, title: k!.title, href: k!.href }));
    return NextResponse.json({ answer, sources, suggest, ai: aiEnabled() });
  };

  if (!aiEnabled()) {
    const hit = keywordAnswer(question);
    return hit ? withSources(hit.text, [hit.id], "none") : withSources(NO_ANSWER, [], "person");
  }

  try {
    const out = await askClaude(history);
    if (!out) return withSources(NO_ANSWER, [], "person");
    return withSources(out.answer.slice(0, 1500), out.sources, out.suggest);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.warn("[support-chat] rate limited by Anthropic");
    else if (e instanceof Anthropic.APIError) console.error("[support-chat] API error", e.status, e.message);
    else console.error("[support-chat]", e instanceof Error ? e.message : e);
    const hit = keywordAnswer(question);
    return hit ? withSources(hit.text, [hit.id], "none") : withSources("Sorry, I couldn't answer just now. Please try again, or choose “Talk to a person”.", [], "person");
  }
}
