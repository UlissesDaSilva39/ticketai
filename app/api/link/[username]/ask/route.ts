import { NextRequest, NextResponse } from "next/server";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { clean } from "@/lib/support/input";
import { aiEnabled } from "@/lib/support/claude";
import { askArtist } from "@/lib/link/ai";
import { displayName, loadLinkPage } from "@/lib/link/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST /api/link/<username>/ask { question }: "Ask <artist>'s AI" (Pro feature).
export async function POST(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const ip = clientIp(req.headers);
  const { username } = await params;
  if (!(await rateLimitShared(`link-ask:${ip}`, 10, 10 * 60 * 1000)).ok) return NextResponse.json({ error: "You've asked a lot of questions. Please wait a few minutes." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const question = clean(b.question, 500);
  if (question.length < 3) return NextResponse.json({ error: "Please type a question." }, { status: 400 });

  const d = await loadLinkPage(clean(username, 60));
  if (!d || !d.canAi || !d.settings.ai_enabled) return NextResponse.json({ error: "This page doesn't have an AI assistant." }, { status: 404 });
  // Keep costs sane: at most 300 AI answers per page per day.
  if (!(await rateLimitShared(`link-ask-page:${d.profile.id}`, 300, 24 * 60 * 60 * 1000)).ok) return NextResponse.json({ error: "The AI is resting for today. Please send a message instead." }, { status: 429 });
  if (!aiEnabled()) return NextResponse.json({ error: "The AI assistant isn't available right now. Please send a message instead." }, { status: 503 });

  const { profile: p, settings, items, events, products } = d;
  const name = displayName(p);
  const facts = [
    `Name: ${name}`,
    p.role && `Role: ${p.role}`,
    p.genre && `Genre: ${p.genre}`,
    p.city && `Based in: ${p.city}`,
    (settings.headline || p.headline) && `Headline: ${settings.headline || p.headline}`,
    p.bio && `Bio: ${p.bio}`,
    settings.ai_notes && `Notes from ${name} (fees, availability, FAQs): ${settings.ai_notes}`,
    settings.featured_title && `Featured release: ${settings.featured_title}`,
    events.length && `Upcoming shows: ${events.map((e) => `${new Date(e.start_date).toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", year: "numeric" })} – ${e.title}${e.venue_name ? ` at ${e.venue_name}` : ""}${e.venue_city ? `, ${e.venue_city}` : ""}`).join("; ")}`,
    products.length && `For sale on GRID: ${products.map((x) => `${x.title} (£${(x.price_pence / 100).toFixed(2)})`).join("; ")}`,
    items.length && `Links on the page: ${items.map((i) => i.title).join("; ")}`,
    [p.spotify && "Spotify", p.youtube && "YouTube", p.soundcloud && "SoundCloud"].filter(Boolean).length && `Music on: ${[p.spotify && "Spotify", p.youtube && "YouTube", p.soundcloud && "SoundCloud"].filter(Boolean).join(", ")}`,
  ].filter(Boolean).join("\n");

  try {
    const out = await askArtist(facts, question);
    if (!out) return NextResponse.json({ answer: `I can't help with that here. You can send ${name} a message instead.`, next: { label: `Message ${name.split(" ")[0]}`, href: `/messages?to=${p.id}` } });
    const go = (t: string) => `/api/link/go?u=${p.id}&t=${encodeURIComponent(t)}`;
    const nextMap: Record<string, { label: string; href: string } | null> = {
      book: { label: "Send a booking request", href: `/messages?to=${p.id}` },
      tickets: events[0] ? { label: "Get tickets", href: go(`event:${events[0].id}`) } : null,
      music: settings.featured_url ? { label: "Listen now", href: go("featured") } : p.spotify ? { label: "Listen on Spotify", href: go("platform:spotify") } : null,
      shop: products[0] ? { label: "See the shop", href: go(`product:${products[0].id}`) } : null,
      follow: null,
      none: null,
    };
    return NextResponse.json({ answer: out.answer.slice(0, 800), next: nextMap[out.next] ?? null });
  } catch (e) {
    console.error("[link-ask]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Sorry, I couldn't answer just now. Please try again." }, { status: 502 });
  }
}
