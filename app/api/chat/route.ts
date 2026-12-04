import { retrieveRelevant } from '@/lib/retrieval';
import { signedInUser, tooMany } from '@/lib/security/route-guard';

export const maxDuration = 30;

export async function POST(req: Request) {
  // Paid AI: members only, 40 messages an hour.
  const user = await signedInUser();
  if (!user) return new Response('Please log in.', { status: 401 });
  const limited = await tooMany(req, 'ai-chat', 40, 60 * 60 * 1000, user.id);
  if (limited) return limited;
  const body = await req.json().catch(() => ({}));
  // Only plain user/assistant turns are accepted; the instructions (system) are always GRID's own.
  const messages: { role: 'user' | 'assistant'; content: string }[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m: { role?: unknown; content?: unknown }) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .slice(-20)
    .map((m: { role: 'user' | 'assistant'; content: string }) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  const lastUserMessage = messages.filter((m) => m.role === 'user').pop();
  const userQuery = lastUserMessage?.content ?? '';

  const sources = retrieveRelevant(userQuery, 3);
  const context = sources
    .map(s => `[${s.id}] ${s.question}\nAnswer: ${s.answer}\nSource: ${s.source}`)
    .join('\n\n');

  const system = `You are a support assistant for a music platform.
Answer ONLY using the knowledge entries below. Cite the entry ID after each claim.
If the entries do not contain the answer, say "I don't have verified information about that" and OFFER to create a support ticket.
Never invent fees, policies, refund outcomes, or shipping times.

KNOWLEDGE ENTRIES:
${context || 'No matching entries found.'}`;

  const apiKey = process.env.ZAI_API_KEY;
  if (!apiKey) {
    return new Response('The help chat is not set up yet.', { status: 503 });
  }

  const zaiRes = await fetch('https://api.z.ai/api/paas/v4/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'glm-4.5-flash',
      messages: [
        { role: 'system', content: system },
        ...messages,
      ],
      stream: true,
    }),
  });

  if (!zaiRes.ok) {
    const err = await zaiRes.text();
    console.error('Z.ai error:', zaiRes.status, err);
    return new Response('The help chat is unavailable right now. Please try again.', { status: 502 });
  }

  return new Response(zaiRes.body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  });
}
