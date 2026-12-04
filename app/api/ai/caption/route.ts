import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { signedInUser, tooMany } from "@/lib/security/route-guard";

const field = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

// POST /api/ai/caption : social captions for an event. Members only, 20 a day.
export async function POST(req: NextRequest) {
  const user = await signedInUser();
  if (!user) return NextResponse.json({ error: "Please log in to write captions." }, { status: 401 });
  const limited = await tooMany(req, "ai-caption", 20, 24 * 60 * 60 * 1000, user.id);
  if (limited) return limited;
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "AI captions aren't set up yet." }, { status: 503 });
  }
  // Created per request so the app builds and runs without an OpenAI key.
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  try {
    const b = await req.json().catch(() => ({}));
    const platforms = Array.isArray(b.platforms) ? b.platforms.filter((p: unknown) => typeof p === "string").slice(0, 8).map((p: string) => p.slice(0, 30)) : [];
    const platformList = platforms.join(", ");

    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content: "You are a social media manager for live events. Write punchy, scroll-stopping captions. Use 1-2 emojis per caption. Include a call to action. Keep captions under 200 characters unless the platform needs more.",
        },
        {
          role: "user",
          content: "Write social media captions for this event:\\n\\nTitle: " + field(b.eventTitle, 200) + "\\nDate: " + field(b.eventDate, 60) + "\\nCity: " + field(b.eventCity, 80) + "\\nDescription: " + field(b.eventDescription, 2000) + "\\n\\nPlatforms: " + platformList,
        },
      ],
      max_tokens: 800,
    });

    const caption = completion.choices[0].message.content || "";
    return NextResponse.json({ caption });
  } catch (err) {
    console.error("[ai/caption]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Couldn't write captions right now. Please try again." }, { status: 500 });
  }
}
