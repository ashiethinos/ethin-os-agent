import { google } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;       // e.g. "Tuesday, 18 March"
  time: string;       // e.g. "10:00 AM – 11:00 AM" or "All day"
  description: string;
  meetLink?: string;
  isAllDay: boolean;
  startDateTime: string; // ISO string for sorting
}

// ─── Get Upcoming Events ─────────────────────────────────────────────────────

export async function getUpcomingEvents(
  auth: OAuth2Client,
  days: number = 2
): Promise<{ success: boolean; events?: CalendarEvent[]; formatted?: string; error?: string }> {
  try {
    const calendar = google.calendar({ version: 'v3', auth });

    const now = new Date();
    const until = new Date();
    until.setDate(until.getDate() + days);

    const res = await calendar.events.list({
      calendarId: 'primary',
      timeMin: now.toISOString(),
      timeMax: until.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 20,
    });

    const items = res.data.items ?? [];

    const events: CalendarEvent[] = items.map((item) => {
      const isAllDay = Boolean(item.start?.date && !item.start?.dateTime);

      let date = '';
      let time = '';
      let startDateTime = '';

      if (isAllDay) {
        const d = new Date(item.start!.date! + 'T00:00:00');
        date = formatDate(d);
        time = 'All day';
        startDateTime = item.start!.date!;
      } else {
        const start = new Date(item.start!.dateTime!);
        const end = new Date(item.end!.dateTime!);
        date = formatDate(start);
        time = `${formatTime(start)} – ${formatTime(end)}`;
        startDateTime = item.start!.dateTime!;
      }

      // Extract Google Meet link if present
      const meetLink =
        item.hangoutLink ??
        item.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri ??
        undefined;

      return {
        id: item.id ?? '',
        title: item.summary ?? '(No title)',
        date,
        time,
        description: item.description ?? '',
        meetLink,
        isAllDay,
        startDateTime,
      };
    });

    const formatted = formatEventsForClaude(events, days);

    return { success: true, events, formatted };
  } catch (err: any) {
    console.error('[Calendar] getUpcomingEvents error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Formatters ──────────────────────────────────────────────────────────────

function formatDate(d: Date): string {
  return d.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

// Formats the events list as a clean text block Claude can easily summarise
function formatEventsForClaude(events: CalendarEvent[], days: number): string {
  if (events.length === 0) {
    return `No events found in the next ${days} day(s).`;
  }

  const lines = [`Upcoming events in the next ${days} day(s):\n`];

  events.forEach((e, i) => {
    lines.push(`${i + 1}. ${e.title}`);
    lines.push(`   Date: ${e.date}`);
    lines.push(`   Time: ${e.time}`);
    if (e.description) lines.push(`   Notes: ${e.description.slice(0, 200)}`);
    if (e.meetLink) lines.push(`   Meet: ${e.meetLink}`);
    lines.push('');
  });

  return lines.join('\n');
}
