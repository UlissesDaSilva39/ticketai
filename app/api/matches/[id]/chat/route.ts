import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { checkNewChatAllowance, chatLimitMessage } from "@/lib/chat-limits";
import { isBlockedError, BLOCKED_TEXT, UUID } from "@/lib/privacy/blocks";
import { safeMessage } from "@/lib/security/api-error";

// POST /api/matches/:id/chat: open a chat with whoever posted this opportunity,
// without handing their id to the browser. Same rules as /api/messages/start
// (weekly new-chat limit by plan, blocks enforced by the database).
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: opp } = await supabase.from("opportunities").select("id, created_by").eq("id", id).maybeSingle();
  const other = opp?.created_by as string | undefined;
  if (!other) return NextResponse.json({ error: "This listing can't take messages." }, { status: 404 });
  if (other === user.id) return NextResponse.json({ error: "This is your own listing." }, { status: 400 });

  const a = user.id < other ? user.id : other;
  const b = user.id < other ? other : user.id;
  const { data: existing } = await supabase.from("conversations").select("id").eq("participant_a", a).eq("participant_b", b).maybeSingle();
  if (existing) return NextResponse.json({ conversationId: existing.id });

  const allowance = await checkNewChatAllowance(user.id);
  if (!allowance.ok) return NextResponse.json({ error: chatLimitMessage(allowance), upgrade: "/pro", limit: allowance }, { status: 402 });
  const { data: created, error } = await supabase.from("conversations").insert({ participant_a: a, participant_b: b, started_by: user.id }).select("id").single();
  if (error) return isBlockedError(error) ? NextResponse.json({ error: BLOCKED_TEXT }, { status: 403 }) : NextResponse.json({ error: safeMessage(error, undefined, "/api/matches/chat") }, { status: 500 });
  return NextResponse.json({ conversationId: created.id });
}
