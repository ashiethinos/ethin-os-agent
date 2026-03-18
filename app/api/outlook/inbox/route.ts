import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { fetchInbox, type OutlookMessage } from '@/lib/outlook';
import { categoriseOutlookEmail } from '@/lib/emailIntelligence';
import { getMicrosoftAccessToken } from '@/lib/microsoftToken';

export async function GET() {
  try {
    const session = await getSession();
    const tok = await getMicrosoftAccessToken(session);
    if (!tok.success) return NextResponse.json({ error: tok.error }, { status: 401 });

    const messages = await fetchInbox(tok.accessToken, 100);

    const withCat = messages.map(m => ({
      ...m,
      categorisation: categoriseOutlookEmail(m),
    }));

    const buckets = {
      respond_fast: [] as Array<OutlookMessage & { categorisation: ReturnType<typeof categoriseOutlookEmail> }>,
      timeline_approaching: [] as Array<OutlookMessage & { categorisation: ReturnType<typeof categoriseOutlookEmail> }>,
      important: [] as Array<OutlookMessage & { categorisation: ReturnType<typeof categoriseOutlookEmail> }>,
      low_priority: [] as Array<OutlookMessage & { categorisation: ReturnType<typeof categoriseOutlookEmail> }>,
    };

    for (const m of withCat) {
      buckets[m.categorisation.category].push(m);
    }

    return NextResponse.json({
      success: true,
      counts: {
        respond_fast: buckets.respond_fast.length,
        timeline_approaching: buckets.timeline_approaching.length,
        important: buckets.important.length,
        low_priority: buckets.low_priority.length,
      },
      buckets,
    });
  } catch (err: any) {
    const msg = String(err?.message ?? '');
    const looksLikeAuth =
      msg.toLowerCase().includes('token is expired') ||
      msg.toLowerCase().includes('lifetime validation failed') ||
      msg.toLowerCase().includes('invalidauthenticationtoken') ||
      msg.toLowerCase().includes('authentication failed');
    return NextResponse.json(
      { error: looksLikeAuth ? 'Microsoft session expired. Please reconnect Outlook/Teams.' : 'Failed to load inbox', detail: msg },
      { status: looksLikeAuth ? 401 : 500 }
    );
  }
}

