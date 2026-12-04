// The AI assistants and what each can draft. Shared by the page and the API.
export type AssistantId = "career" | "booking" | "marketing";
export type Field = { id: string; label: string; kind: "text" | "textarea" | "select" | "member"; options?: string[]; placeholder?: string; required?: boolean; max: number };
export type Task = { id: string; title: string; blurb: string; fields: Field[]; brief: string };

const tone: Field = { id: "tone", label: "Tone", kind: "select", options: ["Friendly", "Professional", "Bold", "Warm and personal"], max: 30 };

export const ASSISTANTS: Record<AssistantId, { name: string; tagline: string; tasks: Task[] }> = {
  career: {
    name: "Career",
    tagline: "Your bio, your plan, your applications.",
    tasks: [
      { id: "bio", title: "Write my bio and headline", blurb: "A short headline, a 2-line bio and a longer bio for your profile and EPK.", brief: "Write a profile headline (max 110 characters), a short bio (2 sentences) and a long bio (about 120 words), in the third person for the long bio.",
        fields: [tone, { id: "highlights", label: "Highlights to include", kind: "textarea", placeholder: "Releases, gigs, radio plays, collaborations, numbers…", max: 800 }] },
      { id: "plan", title: "90-day career plan", blurb: "Clear weekly steps towards one goal, using what GRID offers.", brief: "Write a practical 90-day plan in 3 phases with weekly steps. Mention GRID features only where they genuinely help (GRID Link, Pitch your track, Services, Events, Insights, Rights).",
        fields: [{ id: "goal", label: "Your goal", kind: "text", required: true, placeholder: "e.g. Play 6 paid gigs in London", max: 200 }, { id: "hours", label: "Hours a week you can give", kind: "select", options: ["Under 5", "5 to 10", "10 to 20", "20+"], max: 10 }] },
      { id: "application", title: "Funding or showcase application", blurb: "A strong personal statement for a grant, showcase or label submission.", brief: "Write a personal statement for the application (about 250 words) and a one-line summary.",
        fields: [{ id: "opportunity", label: "What are you applying for?", kind: "text", required: true, placeholder: "e.g. PRS Foundation Women Make Music", max: 200 }, { id: "asks", label: "What do they ask for?", kind: "textarea", placeholder: "Paste the question or criteria", max: 1500 }] },
    ],
  },
  booking: {
    name: "Booking",
    tagline: "Pitches and follow-ups that get replies.",
    tasks: [
      { id: "pitch", title: "Pitch me to a venue or promoter", blurb: "A short, specific booking message you can send on GRID or by email.", brief: "Write a booking pitch with a subject line and a message under 170 words: who they are, why they fit this venue/night, proof (numbers, past gigs), what they're asking for, and a clear next step. No fake claims.",
        fields: [{ id: "to", label: "Send to (GRID member, optional)", kind: "member", placeholder: "@username of the venue or promoter", max: 40 }, { id: "venue", label: "Venue or night", kind: "text", required: true, placeholder: "e.g. Fabric, Room 2", max: 120 }, { id: "when", label: "Dates you'd like", kind: "text", placeholder: "e.g. Any Friday in March", max: 120 }, { id: "fee", label: "Fee or deal you want", kind: "text", placeholder: "e.g. £300 or door split", max: 120 }, tone] },
      { id: "followup", title: "Follow-up message", blurb: "A polite nudge when someone hasn't replied.", brief: "Write a short follow-up (under 90 words) with a subject line. Friendly, no guilt, one clear question.",
        fields: [{ id: "to", label: "Send to (GRID member, optional)", kind: "member", placeholder: "@username", max: 40 }, { id: "context", label: "What did you send before, and when?", kind: "textarea", required: true, max: 800 }] },
      { id: "rider", title: "Simple tech rider and terms", blurb: "A clear one-page rider and booking terms you can attach.", brief: "Write a concise tech rider (equipment, stage, timings) and basic booking terms (fee, deposit, cancellation, travel). Mark anything that must be agreed with the venue.",
        fields: [{ id: "setup", label: "Your setup", kind: "textarea", required: true, placeholder: "e.g. 2 CDJ-3000s, DJM-900, booth monitor", max: 800 }] },
    ],
  },
  marketing: {
    name: "Marketing",
    tagline: "Posts, campaigns and fan updates.",
    tasks: [
      { id: "release", title: "Release announcement posts", blurb: "A GRID post plus Instagram, TikTok and X versions.", brief: "Write a GRID post (max 600 characters), an Instagram caption with up to 8 relevant hashtags, a TikTok video idea with a hook, and an X post (max 270 characters).",
        fields: [{ id: "title", label: "Release or event title", kind: "text", required: true, max: 120 }, { id: "date", label: "Date", kind: "text", placeholder: "e.g. Friday 12 December", max: 60 }, { id: "link", label: "Link (optional)", kind: "text", placeholder: "Your GRID Link or presave", max: 200 }, tone] },
      { id: "campaign", title: "2-week promo plan", blurb: "Day-by-day plan, with an optional Boost budget you approve yourself.", brief: "Write a 14-day promotion plan (day by day, short). If a budget is given, suggest how much of it to put into GRID Boost and why; otherwise suggest a sensible small amount or none.",
        fields: [{ id: "what", label: "What are you promoting?", kind: "text", required: true, placeholder: "e.g. My headline show on 20 Dec", max: 200 }, { id: "budget", label: "Budget (£, optional)", kind: "text", placeholder: "e.g. 50", max: 10 }] },
      { id: "fans", title: "Update for my fans", blurb: "A short newsletter or announcement to your fans.", brief: "Write a fan update with a subject line and a message under 200 words, personal and specific, with one call to action.",
        fields: [{ id: "news", label: "What's the news?", kind: "textarea", required: true, max: 800 }, tone] },
    ],
  },
};

export const isAssistant = (v: unknown): v is AssistantId => v === "career" || v === "booking" || v === "marketing";
// Tasks used from other parts of GRID (not listed on the assistants page).
const HIDDEN_TASKS: Partial<Record<AssistantId, Task[]>> = {
  // "Write it for me" in the home post box.
  marketing: [
      { id: "post", title: "A GRID post", blurb: "One short post for your GRID feed, in your voice.", brief: "Write one GRID feed post (max 500 characters) in the member's voice, with up to 3 relevant #hashtags at the end and one clear ask (listen, come to the show, reply). Return it as a single draft with use_as grid_post. No fake claims.",
        fields: [{ id: "about", label: "What's the post about?", kind: "textarea", required: true, placeholder: "e.g. My new single Lagos Lights is out Friday", max: 600 }, tone] },
  ],
};
export const findTask = (a: AssistantId, t: unknown) => ASSISTANTS[a].tasks.find((x) => x.id === t) ?? HIDDEN_TASKS[a]?.find((x) => x.id === t) ?? null;

/** Cleans what the member typed for a task: only known fields, trimmed, capped. */
export function cleanInput(task: Task, raw: Record<string, unknown>): { input: Record<string, string> } | { error: string } {
  const input: Record<string, string> = {};
  for (const f of task.fields) {
    let v = typeof raw?.[f.id] === "string" ? (raw[f.id] as string).trim().slice(0, f.max) : "";
    if (f.kind === "select" && v && !f.options!.includes(v)) v = "";
    if (f.kind === "member") v = v.replace(/^@/, "").replace(/[^A-Za-z0-9_.-]/g, "");
    if (f.required && !v) return { error: `Fill in “${f.label}”.` };
    if (v) input[f.id] = v;
  }
  return { input };
}
