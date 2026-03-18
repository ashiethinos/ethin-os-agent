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

    const buckets = {
      deadline_approaching: [] as Array<OutlookMessage & { categorisation: ReturnType<typeof categoriseOutlookEmail> }>,
      respond_on_priority: [] as Array<OutlookMessage & { categorisation: ReturnType<typeof categoriseOutlookEmail> }>,
      waiting_for_response: [] as Array<OutlookMessage & { categorisation: ReturnType<typeof categoriseOutlookEmail> }>,
    };

    for (const m of messages) {
      const categorisation = categoriseOutlookEmail(m);
      // Skip spam/marketing so it never appears in Smart Inbox.
      if (categorisation.isSpamOrMarketing) continue;

      buckets[categorisation.category].push({
        ...m,
        categorisation,
      });
    }

    return NextResponse.json({
      success: true,
      counts: {
        deadline_approaching: buckets.deadline_approaching.length,
        respond_on_priority: buckets.respond_on_priority.length,
        waiting_for_response: buckets.waiting_for_response.length,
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

