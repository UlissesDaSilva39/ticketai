import { NextRequest, NextResponse } from 'next/server';
import { runTicketmasterSync, runRssSync } from '@/lib/ingestion';
import { bearerMatches, isGridAdmin, signedInUser } from '@/lib/security/route-guard';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Only GRID admins, or a scheduled job sending the CRON_SECRET, can start an import.
export async function POST(req: NextRequest) {
  if (!bearerMatches(req, process.env.CRON_SECRET)) {
    const user = await signedInUser();
    if (!user || !(await isGridAdmin(user.id))) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const source = body.source ?? 'ticketmaster';
    const maxResults = Math.min(Number(body.maxResults ?? 500), 500);

    if (source === 'ticketmaster') {
      return NextResponse.json(await runTicketmasterSync(maxResults));
    }
    if (source === 'rss') {
      return NextResponse.json(await runRssSync());
    }
    return NextResponse.json({ error: 'Unknown source.' }, { status: 400 });
  } catch (err) {
    console.error('[ingestion/sync]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Import failed.' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ error: 'Not found.' }, { status: 404 });
}