import { NextRequest, NextResponse } from 'next/server';
import { client, MODEL } from '@/lib/claude';
import { sendEmail, getAuthenticatedClient } from '@/lib/gmail';
import { getUpcomingEvents } from '@/lib/calendar';
import { getSession } from '@/lib/session';
import { processPendingFollowups } from '@/lib/gmail';
import Anthropic from '@anthropic-ai/sdk';

// ─── GET /api/cron/deadline-reminder ─────────────────────────────────────────
// Called at 9:00 AM daily by Vercel Cron
// 1. Fetches Google Calendar events for the next 2 days
// 2. Passes them to Claude to format as a clear digest
// 3. Emails the digest to the authenticated user
// 4. Also processes any pending follow-up emails that are due

export async function GET(req: NextRequest) {
  // Vercel Cron auth in production
  if (process.env.NODE_ENV === 'production') {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
    }
  }

  try {
    console.log('[Cron] Deadline reminder started');

    const session = await getSession();

    if (!session.tokens?.access_token) {
      console.log('[Cron] No authenticated user — skipping');
      return NextResponse.json({ skipped: true, reason: 'No authenticated user' });
    }

    const auth = getAuthenticatedClient(session.tokens);

    // ── Step 1: Fetch calendar events for next 2 days ─────────────────────
    const { events, formatted, success } = await getUpcomingEvents(auth, 2);

    if (!success) {
      throw new Error('Failed to fetch calendar events');
    }

    const today = new Date().toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

    // ── Step 2: Ask Claude to format the digest ───────────────────────────
    // Even if there are no events, Claude will respond gracefully
    const formatResponse = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: `You are EthinOS, the AI Chief of Staff for Ashi Singh at Ethinos Digital Marketing Agency.
Format calendar data into a clean, scannable morning digest. Be concise and actionable.`,
      messages: [
        {
          role: 'user',
          content: `Today is ${today}. Here are the upcoming calendar events for the next 2 days:

${formatted}

Format this as a deadline digest using exactly this structure:

DIGEST_START
📅 DEADLINE DIGEST — ${today}

TODAY:
[List today's events as: • [Time] [Event name] [Meet link if available]]
[If none: • No events today — clear runway 🚀]

TOMORROW:
[List tomorrow's events as: • [Time] [Event name] [Meet link if available]]
[If none: • Nothing scheduled]

HEADS UP:
[1-2 sentence summary of what needs attention or preparation today. Be specific and actionable.]
DIGEST_END

If there are no events at all, still use the format but mention it's a clear day.`,
        },
      ],
    });

    const rawDigest = formatResponse.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n');

    // ── Step 3: Process pending follow-up emails ──────────────────────────
    let followupsProcessed = 0;
    try {
      await processPendingFollowups(auth);
      followupsProcessed = 1; // We don't track exact count yet
      console.log('[Cron] Pending follow-ups processed');
    } catch (err) {
      console.error('[Cron] Follow-up processing error (non-fatal):', err);
    }

    // ── Step 4: Send digest email ─────────────────────────────────────────
    if (session.userEmail) {
      const plainText = extractDigestContent(rawDigest, today);
      await sendEmail(
        auth,
        session.userEmail,
        `📅 EthinOS Deadline Digest — ${today}`,
        plainText
      );
      console.log(`[Cron] Deadline digest sent to ${session.userEmail}`);
    }

    return NextResponse.json({
      success: true,
      date: today,
      eventsFound: events?.length ?? 0,
      digest: rawDigest,
      followupsProcessed,
    });
  } catch (err: any) {
    console.error('[Cron] Deadline reminder failed:', err.message);
    return NextResponse.json(
      { error: 'Deadline reminder failed', detail: err.message },
      { status: 500 }
    );
  }
}

// ─── Extract digest content ───────────────────────────────────────────────────

function extractDigestContent(raw: string, date: string): string {
  const match = raw.match(/DIGEST_START([\s\S]*?)DIGEST_END/);
  const content = match ? match[1].trim() : raw;

  return `${content}

${'─'.repeat(50)}
Delivered by EthinOS · Your AI Chief of Staff
To check your full calendar, open the EthinOS dashboard.
`;
}