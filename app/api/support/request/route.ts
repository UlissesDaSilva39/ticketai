import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { aiEnabled, summariseForTeam, type SupportSummary } from "@/lib/support/claude";
import { EMAIL, clean, hashIp, looksLikeBot, newRef, readHistory } from "@/lib/support/input";
import { sendSupportMail, supportInbox } from "@/lib/support/mail";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST /api/support/request: "Talk to a person". Saves the question (with the
// chat so far and a short AI summary) for the team, who reply by email.
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!(await rateLimitShared(`support-req:${ip}`, 5, 60 * 60 * 1000)).ok) {
    return NextResponse.json({ error: "You've sent a few requests already. We'll reply soon, or try again in an hour." }, { status: 429 });
  }
  const b = await req.json().catch(() => ({}));
  if (looksLikeBot(b)) return NextResponse.json({ ok: true, ref: newRef() });

  const name = clean(b.name, 100);
  const email = clean(b.email, 254).toLowerCase();
  const question = clean(b.question, 4000);
  const history = readHistory(b.transcript, 20);
  if (name.length < 2) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (question.length < 10) return NextResponse.json({ error: "Please tell us a little more (at least 10 characters)." }, { status: 400 });
  if (b.consent !== true) return NextResponse.json({ error: "Please confirm we can use your details to reply." }, { status: 400 });

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();

  let summary: SupportSummary | null = null;
  if (aiEnabled()) summary = await summariseForTeam(question, history).catch((e) => (console.error("[support-req] summary failed:", e instanceof Error ? e.message : e), null));

  const ref = newRef();
  const { data, error } = await createAdminClient()
    .from("support_requests")
    .insert({ ref, user_id: user?.id ?? null, name, email, question, transcript: history, summary: summary?.summary ?? null, topic: summary?.topic ?? null, urgency: summary?.urgency ?? "normal", ip_hash: hashIp(ip) })
    .select("id")
    .single();
  if (error) {
    console.error("[support-req]", error.message);
    return NextResponse.json({ error: "We couldn't send your request right now. Please try again shortly, or use the Contact page." }, { status: 500 });
  }

  await Promise.all([
    sendSupportMail({
      to: supportInbox(),
      replyTo: email,
      subject: `[GRID support ${ref}]${summary?.urgency === "high" ? " URGENT" : ""} ${summary?.topic ?? "request"} from ${name}`,
      text: `${summary ? `AI summary: ${summary.summary}\nTopic: ${summary.topic} · Urgency: ${summary.urgency}\n\n` : ""}Question:\n${question}\n\nFrom: ${name} <${email}>\nMember: ${user ? "yes" : "no"}\n\nReply in Admin → Support.`,
    }),
    sendSupportMail({
      to: email,
      subject: `We've got your message (${ref})`,
      text: `Hi ${name},\n\nThanks for contacting GRID. A member of the team will reply to this email address, usually within 2 working days.\n\nYour reference: ${ref}\nYour message:\n${question}\n\nGRID Support`,
    }),
  ]);
  return NextResponse.json({ ok: true, ref, id: data.id });
}
