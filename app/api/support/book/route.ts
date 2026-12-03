import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { EMAIL, clean, looksLikeBot } from "@/lib/support/input";
import { buildIcs, slotLabel, slotMinutesFor } from "@/lib/support/schedule";
import { loadOpenSlots } from "@/lib/support/slots-server";
import { organiserEmail, sendSupportMail, supportInbox } from "@/lib/support/mail";

export const dynamic = "force-dynamic";

// POST /api/support/book: books a call with the GRID team in one of the open
// slots. Both sides get an email with a calendar invite (.ics).
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!(await rateLimitShared(`support-book:${ip}`, 5, 60 * 60 * 1000)).ok) {
    return NextResponse.json({ error: "Too many booking attempts. Please try again in an hour." }, { status: 429 });
  }
  const b = await req.json().catch(() => ({}));
  if (looksLikeBot(b)) return NextResponse.json({ ok: true });

  const name = clean(b.name, 100);
  const email = clean(b.email, 254).toLowerCase();
  const topic = clean(b.topic, 500);
  const slot = clean(b.slot, 40);
  if (name.length < 2) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (topic.length < 5) return NextResponse.json({ error: "Please tell us briefly what the call is about." }, { status: 400 });
  if (b.consent !== true) return NextResponse.json({ error: "Please confirm we can use your details for the call." }, { status: 400 });
  if (!(await rateLimitShared(`support-book:email:${email}`, 3, 24 * 60 * 60 * 1000)).ok) {
    return NextResponse.json({ error: "You already have calls booked. Check your email for the details." }, { status: 429 });
  }

  // The slot must be one we actually offer right now.
  let hours;
  try {
    const open = await loadOpenSlots();
    hours = open.hours;
    if (!open.slots.includes(slot)) return NextResponse.json({ error: "Sorry, that time has just gone. Please pick another.", code: "slot_taken" }, { status: 409 });
  } catch {
    return NextResponse.json({ error: "Booking isn't available right now. Please choose “Talk to a person” instead." }, { status: 503 });
  }

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();

  // Link to an earlier "Talk to a person" request only if it's the same email.
  let requestId: string | null = null;
  if (typeof b.requestId === "string" && /^[0-9a-f-]{36}$/i.test(b.requestId)) {
    const { data: r } = await admin.from("support_requests").select("id, email").eq("id", b.requestId).maybeSingle();
    if (r && r.email === email) requestId = r.id;
  }

  const minutes = slotMinutesFor(hours, slot);
  const start = new Date(slot);
  const { data, error } = await admin
    .from("support_bookings")
    .insert({ request_id: requestId, user_id: user?.id ?? null, name, email, topic, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minutes * 60000).toISOString() })
    .select("id")
    .single();
  if (error) {
    // 23505: someone booked the same slot a moment earlier.
    if (error.code === "23505") return NextResponse.json({ error: "Sorry, that time has just gone. Please pick another.", code: "slot_taken" }, { status: 409 });
    console.error("[support-book]", error.message);
    return NextResponse.json({ error: "We couldn't book that right now. Please try again shortly." }, { status: 500 });
  }

  const when = `${slotLabel(slot)} (UK time)`;
  const ics = buildIcs({
    uid: `${data.id}@grid-support`,
    start,
    minutes,
    summary: "Call with GRID Support",
    description: `${minutes}-minute call with the GRID team.\nTopic: ${topic}\nWe'll email you a joining link or call you before the start time.`,
    organizerEmail: organiserEmail(),
    attendeeEmail: email,
    attendeeName: name,
  });
  const emailed = await sendSupportMail({
    to: email,
    subject: `Your call with GRID: ${when}`,
    text: `Hi ${name},\n\nYour ${minutes}-minute call with the GRID team is booked for ${when}.\nTopic: ${topic}\n\nThe calendar invite is attached. We'll send a joining link before the call. If you need to change it, just reply to this email.\n\nGRID Support`,
    replyTo: supportInbox() || undefined,
    ics,
  });
  await sendSupportMail({ to: supportInbox(), replyTo: email, subject: `[GRID call booked] ${when} with ${name}`, text: `${name} <${email}> booked a ${minutes}-minute call.\nWhen: ${when}\nTopic: ${topic}\nMember: ${user ? "yes" : "no"}\n\nSee Admin → Support.`, ics });

  return NextResponse.json({ ok: true, id: data.id, startsAt: start.toISOString(), minutes, emailed });
}
