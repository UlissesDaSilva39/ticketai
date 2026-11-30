import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { CONTACT_TOPICS, isContactTopic } from "@/lib/contact";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;
// Strip control characters (keeps new lines and tabs) so nothing odd reaches email or the admin page.
const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "";

// POST /api/contact: the public "Contact GRID" form.
// Spam and abuse protection: honeypot field, minimum fill time, per-IP and
// per-email rate limits, strict validation and length limits, and the IP is
// only stored as a one-way hash.
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!rateLimit(`contact:ip:${ip}`, 5, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "You've sent a few messages already. Please try again in an hour." }, { status: 429 });
  }
  const b = await req.json().catch(() => ({}));

  // Bots fill hidden fields and submit instantly: pretend it worked, store nothing.
  const tooFast = typeof b.startedAt !== "number" || Date.now() - b.startedAt < 3000;
  if (clean(b.website, 200) || tooFast) return NextResponse.json({ ok: true });

  const name = clean(b.name, 100);
  const email = clean(b.email, 254).toLowerCase();
  const message = clean(b.message, 5000);
  const topic = isContactTopic(b.topic) ? b.topic : null;
  if (name.length < 2) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (!topic) return NextResponse.json({ error: "Please choose what it's about." }, { status: 400 });
  if (message.length < 10) return NextResponse.json({ error: "Please write a little more (at least 10 characters)." }, { status: 400 });
  if (b.consent !== true) return NextResponse.json({ error: "Please confirm we can use your details to reply." }, { status: 400 });
  if (!rateLimit(`contact:email:${email}`, 3, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "We've already received your messages. We'll reply soon." }, { status: 429 });
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "grid";
  const ipHash = createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);

  const { error } = await createAdminClient().from("contact_messages").insert({ name, email, topic, message, user_id: user?.id ?? null, ip_hash: ipHash });
  if (error) {
    console.error("[contact]", error.message);
    return NextResponse.json({ error: "We couldn't send your message right now. Please try again shortly." }, { status: 500 });
  }

  // Optional email alert to the GRID team (set CONTACT_INBOX and RESEND_API_KEY in Vercel).
  const inbox = process.env.CONTACT_INBOX;
  if (inbox && process.env.RESEND_API_KEY) {
    const label = CONTACT_TOPICS.find((t) => t.id === topic)?.label ?? topic;
    await new Resend(process.env.RESEND_API_KEY).emails
      .send({
        from: "GRID Contact <onboarding@resend.dev>",
        to: inbox,
        replyTo: email,
        subject: `[GRID contact] ${label} from ${name}`.slice(0, 150),
        text: `${message}\n\nFrom: ${name} <${email}>\nTopic: ${label}\nMember: ${user ? "yes" : "no"}`,
      })
      .catch((e: unknown) => console.error("[contact] alert email failed:", e instanceof Error ? e.message : e));
  }
  return NextResponse.json({ ok: true });
}
