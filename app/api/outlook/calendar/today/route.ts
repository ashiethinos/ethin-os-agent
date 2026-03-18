import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getMicrosoftAccessToken } from '@/lib/microsoftToken';
import { fetchCalendarView } from '@/lib/outlook';

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function getTodayRangeInIst(): { start: string; end: string; timeZone: string } {
  const timeZone = 'Asia/Kolkata';
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => {
      if (p.type !== 'literal') acc[p.type] = p.value;
      return acc;
    }, {});

  const yyyy = parts.year;
  const mm = parts.month ?? pad2(now.getMonth() + 1);
  const dd = parts.day ?? pad2(now.getDate());

  // Use UTC timestamps in the query string to avoid '+' being treated as space.
  // We still ask Graph to render in IST via the Prefer timezone header.
  const startIst = new Date(`${yyyy}-${mm}-${dd}T00:00:00+05:30`);
  const endIstExclusive = new Date(startIst.getTime() + 24 * 60 * 60 * 1000);
  return { start: startIst.toISOString(), end: endIstExclusive.toISOString(), timeZone };
}

export async function GET() {
  try {
    const session = await getSession();
    const tok = await getMicrosoftAccessToken(session);
    if (!tok.success) return NextResponse.json({ error: tok.error }, { status: 401 });

    const { start, end, timeZone } = getTodayRangeInIst();
    const events = await fetchCalendarView(tok.accessToken, { startDateTime: start, endDateTime: end, timeZone, maxEvents: 20 });

    return NextResponse.json({ success: true, timeZone, range: { start, end }, events });
  } catch (err: any) {
    const msg = String(err?.message ?? '');
    console.error('[Calendar] today error:', msg);
    const looksLikeAuth =
      msg.toLowerCase().includes('token is expired') ||
      msg.toLowerCase().includes('lifetime validation failed') ||
      msg.toLowerCase().includes('invalidauthenticationtoken') ||
      msg.toLowerCase().includes('authentication failed');
    return NextResponse.json(
      { error: looksLikeAuth ? 'Microsoft session expired. Please reconnect Outlook/Teams.' : 'Failed to load meetings', detail: msg },
      { status: looksLikeAuth ? 401 : 500 }
    );
  }
}

