// Server-only: the AI monthly report on Insights (Claude). Pro feature.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { SUPPORT_MODEL } from "@/lib/support/claude";
import type { Insights } from "./server";

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 }));

export const ReportSchema = z.object({ headline: z.string(), highlights: z.array(z.string()), next_steps: z.array(z.string()) });
export type Report = z.infer<typeof ReportSchema>;

const SYSTEM = `You are GRID's music-career analyst. You write a short report for an independent artist about their GRID Link page and public platform numbers.
- Use ONLY the numbers given. Never invent figures, causes you can't see in the data, streams or money.
- headline: one plain sentence on the most important change.
- highlights: two or three short sentences with specific numbers from the data.
- next_steps: two or three concrete actions the artist can take on GRID this month (for example pin a link, add a show, turn on fan emails, post the link in their bio, ask fans to join their list).
- Friendly British English. If there is very little data, say so kindly and focus next steps on getting visitors.`;

export async function writeReport(d: Insights): Promise<Report | null> {
  const s = d.summary;
  const data = {
    period_days: s.days,
    visits: s.current.views, visits_before: s.previous.views,
    people: s.current.visitors, people_before: s.previous.visitors,
    link_clicks: s.current.clicks, link_clicks_before: s.previous.clicks,
    click_rate_percent: s.current.ctr,
    top_links: s.topLinks.slice(0, 5),
    traffic_sources: s.sources.slice(0, 5),
    fans_on_list: d.fans.total, new_fans: d.fans.new,
    platforms: d.platforms.filter((p) => p.now).map((p) => ({ platform: p.platform, followers: p.now?.followers, followers_before: p.before?.followers ?? null, views: p.now?.views, views_before: p.before?.views ?? null })),
  };
  const res = await anthropic().beta.messages.parse({
    model: SUPPORT_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(ReportSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: `<stats>\n${JSON.stringify(data)}\n</stats>` }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) return null;
  const r = res.parsed_output;
  return { headline: r.headline.slice(0, 300), highlights: r.highlights.slice(0, 3).map((x) => x.slice(0, 300)), next_steps: r.next_steps.slice(0, 3).map((x) => x.slice(0, 300)) };
}
