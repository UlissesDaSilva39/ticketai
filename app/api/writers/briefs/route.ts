import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { BRIEF_TERMS_VERSION, checkBrief, type BriefInput, type UseType } from "@/lib/writers/briefs";
import { people } from "@/lib/writers/server";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? null : r.data ?? []; };

// GET /api/writers/briefs : open briefs (newest first, not from blocked members) and my own briefs.
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const limit = Math.min(50, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? 30) || 30));
  const today = new Date().toISOString().slice(0, 10);
  const hidden = new Set(await hiddenUserIds(user.id));
  const [open, mine] = await Promise.all([
    quiet(admin.from("writer_briefs").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(100)),
    quiet(admin.from("writer_briefs").select("*").eq("poster_id", user.id).order("created_at", { ascending: false }).limit(50)),
  ]);
  if (open === null || mine === null) return NextResponse.json({ ready: false, briefs: [], mine: [] });
  const live = open.filter((b) => b.poster_id !== user.id && !hidden.has(b.poster_id as string) && (!b.deadline || String(b.deadline) >= today)).slice(0, limit);
  const ids = [...live, ...mine].map((b) => b.id as string);
  const pitches = ids.length ? (await quiet(admin.from("writer_brief_pitches").select("brief_id, pitcher_id").in("brief_id", ids))) ?? [] : [];
  const ppl = await people(live.map((b) => b.poster_id as string));
  const shape = (b: Row) => ({
    id: b.id, title: b.title, company: b.company, description: b.description, useType: b.use_type as UseType, budgetMin: b.budget_min_pence, budgetMax: b.budget_max_pence,
    genres: b.genres, deadline: b.deadline, status: b.status, createdAt: b.created_at, poster: ppl.get(b.poster_id as string) ?? null,
    pitches: pitches.filter((p) => p.brief_id === b.id).length, pitchedByMe: pitches.some((p) => p.brief_id === b.id && p.pitcher_id === user.id),
  });
  return NextResponse.json({ ready: true, briefs: live.map(shape), mine: mine.map(shape) }, { headers: { "cache-control": "no-store" } });
}

// POST /api/writers/briefs : post a brief (free). The poster accepts the pitch terms.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`writers-brief:${user.id}`, 5, 24 * 60 * 60 * 1000).ok) return NextResponse.json({ error: "You can post up to 5 briefs a day." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const pence = (v: unknown) => (v === null || v === undefined || v === "" ? null : Math.round(Number(v)));
  const input: BriefInput = {
    title: String(b.title ?? "").trim(), company: String(b.company ?? "").trim().slice(0, 120) || null, description: String(b.description ?? "").trim(),
    useType: b.useType, budgetMin: pence(b.budgetMin), budgetMax: pence(b.budgetMax),
    genres: (Array.isArray(b.genres) ? b.genres : String(b.genres ?? "").split(",")).map((g: unknown) => String(g).trim()).filter(Boolean).slice(0, 6),
    deadline: String(b.deadline ?? "").trim() || null,
  };
  const problem = checkBrief(input);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  if (b.acceptTerms !== true) return NextResponse.json({ error: "Please accept the pitch terms." }, { status: 400 });
  const { data, error } = await createAdminClient().from("writer_briefs").insert({
    poster_id: user.id, title: input.title, company: input.company, description: input.description, use_type: input.useType,
    budget_min_pence: input.budgetMin, budget_max_pence: input.budgetMax, genres: input.genres, deadline: input.deadline,
    status: "open", terms_version: BRIEF_TERMS_VERSION,
  }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Briefs are being set up. Try again soon." }, { status: 503 });
  return NextResponse.json({ id: data.id });
}
