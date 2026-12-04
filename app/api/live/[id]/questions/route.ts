import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID, currentUser, displayName } from "@/lib/live/server";
import { cleanQuestion, rankQuestions, type Question } from "@/lib/live/sessions";

export const dynamic = "force-dynamic";

const NOT_READY = { questions: [], ready: false };

// GET /api/live/<id>/questions: the session's Q&A, best questions first.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const { user } = await currentUser();
  const admin = createAdminClient();
  const q = (cols: string) => admin.from("live_questions").select(cols).eq("stream_id", id).eq("hidden", false).order("created_at", { ascending: true }).limit(200);
  // "priority" arrives with the part 2 SQL; before that every question is a normal one.
  let res = await q("id, user_id, body, votes, answered_at, created_at, priority");
  if (res.error) res = await q("id, user_id, body, votes, answered_at, created_at");
  const { data: rows, error } = res as unknown as { data: { id: string; user_id: string | null; body: string; votes: number; answered_at: string | null; created_at: string; priority?: boolean }[] | null; error: unknown };
  if (error) return NextResponse.json(NOT_READY, { headers: { "cache-control": "no-store" } });

  const qs = rows ?? [];
  const askers = [...new Set(qs.map((q) => q.user_id).filter((x): x is string => !!x))];
  const [{ data: people }, { data: myVotes }] = await Promise.all([
    askers.length ? admin.from("profiles").select("id, full_name, username").in("id", askers) : Promise.resolve({ data: [] as { id: string; full_name: string | null; username: string | null }[] }),
    user && qs.length ? admin.from("live_question_votes").select("question_id").eq("user_id", user.id).in("question_id", qs.map((q) => q.id)) : Promise.resolve({ data: [] as { question_id: string }[] }),
  ]);
  const name = new Map((people ?? []).map((p) => [p.id, displayName(p)]));
  const voted = new Set((myVotes ?? []).map((v) => v.question_id));
  const questions: Question[] = qs.map((q) => ({
    id: q.id,
    body: q.body,
    votes: q.votes,
    answered: !!q.answered_at,
    mine: !!user && q.user_id === user.id,
    voted: voted.has(q.id),
    name: q.user_id ? name.get(q.user_id) ?? "GRID member" : "GRID member",
    at: q.created_at,
    priority: !!q.priority,
  }));
  return NextResponse.json({ questions: rankQuestions(questions), ready: true }, { headers: { "cache-control": "no-store" } });
}

// POST /api/live/<id>/questions { body }: ask the host a question.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Log in to ask a question." }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  if (!rateLimit(`live-q:${user.id}`, 5, 60_000).ok) return NextResponse.json({ error: "One question at a time 🙂 Try again in a minute." }, { status: 429 });

  const b = await req.json().catch(() => ({}));
  const body = cleanQuestion(b.body);
  if (!body) return NextResponse.json({ error: "Write your question (at least 3 characters)." }, { status: 400 });

  const admin = createAdminClient();
  const { data: s, error: sErr } = await admin.from("live_streams").select("status, format, qa_enabled").eq("id", id).maybeSingle();
  if (sErr) return NextResponse.json({ error: "Sessions are being switched on. Please try again soon." }, { status: 503 });
  if (!s) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  if (!s.format || s.qa_enabled === false) return NextResponse.json({ error: "Questions are off for this live." }, { status: 400 });
  if (s.status === "ended") return NextResponse.json({ error: "This session has ended." }, { status: 409 });

  const { data, error } = await admin.from("live_questions").insert({ stream_id: id, user_id: user.id, body }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Couldn't send your question. Try again." }, { status: 500 });
  return NextResponse.json({ id: data.id });
}
