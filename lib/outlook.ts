import 'isomorphic-fetch';
import { Client } from '@microsoft/microsoft-graph-client';

// ─── Graph Client Factory ─────────────────────────────────────────────────────

export function getGraphClient(accessToken: string): Client {
  return Client.init({
    authProvider: (done) => done(null, accessToken),
  });
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface OutlookMessage {
  id: string;
  subject: string;
  bodyPreview: string;
  body?: string;
  from: {
    name: string;
    email: string;
  };
  receivedAt: string;
  isRead: boolean;
  conversationId: string;
  webLink?: string;
  importance: 'low' | 'normal' | 'high';
}

export interface EmailCategory {
  category: 'deadline_approaching' | 'respond_on_priority' | 'waiting_for_response';
  label: string;
  urgencyScore: number;
  summary: string;
  suggestedAction: string;
  senderContext: string;
  // True when the message looks like spam/marketing and should not appear in Smart Inbox.
  isSpamOrMarketing: boolean;
}

export interface CategorisedEmail extends OutlookMessage {
  categorisation: EmailCategory;
}

export interface OutlookEventInput {
  subject: string;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
  attendees?: Array<{ email: string; name?: string }>;
  body?: string;
  location?: string;
  isOnlineMeeting?: boolean;
}

export interface OutlookCalendarEvent {
  id: string;
  subject: string;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
  location?: string;
  isOnlineMeeting?: boolean;
  joinUrl?: string;
  webLink?: string;
  organizer?: { name?: string; email?: string };
}

// ─── Fetch Inbox ──────────────────────────────────────────────────────────────

export async function fetchInbox(
  accessToken: string,
  maxMessages = 25
): Promise<OutlookMessage[]> {
  try {
    const client = getGraphClient(accessToken);

    const response = await client
      .api('/me/messages')
      .select('id,subject,bodyPreview,from,receivedDateTime,isRead,conversationId,webLink,importance')
      .filter('isDraft eq false')
      .orderby('receivedDateTime desc')
      .top(maxMessages)
      .get();

    return (response.value ?? []).map((msg: any): OutlookMessage => ({
      id: msg.id,
      subject: msg.subject ?? '(No subject)',
      bodyPreview: msg.bodyPreview ?? '',
      from: {
        name: msg.from?.emailAddress?.name ?? 'Unknown',
        email: msg.from?.emailAddress?.address ?? '',
      },
      receivedAt: msg.receivedDateTime,
      isRead: msg.isRead ?? false,
      conversationId: msg.conversationId ?? '',
      webLink: msg.webLink,
      importance: msg.importance ?? 'normal',
    }));
  } catch (err: any) {
    console.error('[Outlook] fetchInbox error:', err.message);
    throw err;
  }
}

// ─── Create Teams Meeting (Calendar Event) ────────────────────────────────────
// NOTE: This creates a calendar event with a Teams meeting link.

export async function createTeamsMeetingEvent(
  accessToken: string,
  input: OutlookEventInput
): Promise<{ success: boolean; eventId?: string; joinUrl?: string; webLink?: string; error?: string }> {
  try {
    const client = getGraphClient(accessToken);

    const timeZone = input.start.timeZone ?? input.end.timeZone ?? 'Asia/Kolkata';

    const attendees = (input.attendees ?? [])
      .filter(a => a.email)
      .map(a => ({
        emailAddress: { address: a.email, name: a.name },
        type: 'required',
      }));

    const created = await client.api('/me/events').post({
      subject: input.subject,
      body: input.body
        ? { contentType: 'Text', content: input.body }
        : { contentType: 'Text', content: '' },
      start: { dateTime: input.start.dateTime, timeZone },
      end: { dateTime: input.end.dateTime, timeZone },
      location: input.location ? { displayName: input.location } : undefined,
      attendees: attendees.length ? attendees : undefined,
      isOnlineMeeting: input.isOnlineMeeting ?? true,
      onlineMeetingProvider: 'teamsForBusiness',
    });

    return {
      success: true,
      eventId: created?.id,
      joinUrl: created?.onlineMeeting?.joinUrl,
      webLink: created?.webLink,
    };
  } catch (err: any) {
    console.error('[Outlook] createTeamsMeetingEvent error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Fetch Calendar (Today) ───────────────────────────────────────────────────

export async function fetchCalendarView(
  accessToken: string,
  input: { startDateTime: string; endDateTime: string; timeZone?: string; maxEvents?: number }
): Promise<OutlookCalendarEvent[]> {
  const client = getGraphClient(accessToken);
  const timeZone = input.timeZone ?? 'Asia/Kolkata';
  const maxEvents = Math.max(1, Math.min(input.maxEvents ?? 20, 100));

  const res = await client
    .api('/me/calendarView')
    .header('Prefer', `outlook.timezone="${timeZone}"`)
    .query({ startDateTime: input.startDateTime, endDateTime: input.endDateTime })
    .select('id,subject,start,end,location,isOnlineMeeting,onlineMeeting,webLink,organizer')
    .orderby('start/dateTime')
    .top(maxEvents)
    .get();

  const items = res?.value ?? [];
  return items.map((e: any): OutlookCalendarEvent => ({
    id: String(e.id),
    subject: e.subject ?? '(No title)',
    start: { dateTime: e.start?.dateTime, timeZone: e.start?.timeZone },
    end: { dateTime: e.end?.dateTime, timeZone: e.end?.timeZone },
    location: e.location?.displayName ?? undefined,
    isOnlineMeeting: Boolean(e.isOnlineMeeting),
    joinUrl: e.onlineMeeting?.joinUrl ?? undefined,
    webLink: e.webLink ?? undefined,
    organizer: {
      name: e.organizer?.emailAddress?.name ?? undefined,
      email: e.organizer?.emailAddress?.address ?? undefined,
    },
  }));
}

// ─── Read Full Thread ─────────────────────────────────────────────────────────

export async function readThread(
  accessToken: string,
  conversationId: string
): Promise<{ success: boolean; content?: string; error?: string }> {
  try {
    const client = getGraphClient(accessToken);

    const response = await client
      .api('/me/messages')
      .select('subject,bodyPreview,body,from,receivedDateTime,toRecipients')
      .filter(`conversationId eq '${conversationId}'`)
      .orderby('receivedDateTime asc')
      .top(10)
      .get();

    const messages = response.value ?? [];

    const content = messages
      .map((msg: any) => {
        const from = msg.from?.emailAddress?.name ?? 'Unknown';
        const date = new Date(msg.receivedDateTime).toLocaleString('en-IN');
        const body = msg.body?.content
          ? msg.body.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800)
          : msg.bodyPreview ?? '';
        return `--- Message ---\nFrom: ${from}\nDate: ${date}\nSubject: ${msg.subject}\n\n${body}`;
      })
      .join('\n\n');

    return { success: true, content };
  } catch (err: any) {
    console.error('[Outlook] readThread error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Send Email ───────────────────────────────────────────────────────────────

export async function sendEmail(
  accessToken: string,
  to: string,
  subject: string,
  body: string,
  replyToMessageId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const client = getGraphClient(accessToken);

    if (replyToMessageId) {
      // Reply to existing thread
      await client.api(`/me/messages/${replyToMessageId}/reply`).post({
        message: {
          toRecipients: [{ emailAddress: { address: to } }],
        },
        comment: body,
      });
    } else {
      // New email
      await client.api('/me/sendMail').post({
        message: {
          subject,
          body: { contentType: 'Text', content: body },
          toRecipients: [{ emailAddress: { address: to } }],
        },
        saveToSentItems: true,
      });
    }

    return { success: true };
  } catch (err: any) {
    console.error('[Outlook] sendEmail error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Schedule Email ───────────────────────────────────────────────────────────
// Microsoft "scheduled send" is not consistently available via Graph across tenants.
// We implement a safe fallback: create a draft and return its id.
// (A real scheduler can be implemented via background job + send at time.)

export async function scheduleEmail(
  accessToken: string,
  to: string,
  subject: string,
  body: string,
  sendAt: Date
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const client = getGraphClient(accessToken);

    // Create draft
    const draft = await client.api('/me/messages').post({
      subject,
      body: { contentType: 'Text', content: body },
      toRecipients: [{ emailAddress: { address: to } }],
    });

    // NOTE: We intentionally do NOT send now.
    // We store sendAt nowhere here; the caller should persist scheduling metadata.
    void sendAt;

    return { success: true, messageId: draft.id };
  } catch (err: any) {
    console.error('[Outlook] scheduleEmail error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Search Emails ────────────────────────────────────────────────────────────

export async function searchEmails(
  accessToken: string,
  query: string,
  maxResults = 5
): Promise<{ success: boolean; messages?: OutlookMessage[]; error?: string }> {
  try {
    const client = getGraphClient(accessToken);

    const response = await client
      .api('/me/messages')
      .select('id,subject,bodyPreview,from,receivedDateTime,conversationId')
      .search(`"${query}"`)
      .top(maxResults)
      .get();

    const messages = (response.value ?? []).map((msg: any): OutlookMessage => ({
      id: msg.id,
      subject: msg.subject ?? '(No subject)',
      bodyPreview: msg.bodyPreview ?? '',
      from: {
        name: msg.from?.emailAddress?.name ?? 'Unknown',
        email: msg.from?.emailAddress?.address ?? '',
      },
      receivedAt: msg.receivedDateTime,
      isRead: msg.isRead ?? false,
      conversationId: msg.conversationId ?? '',
      importance: 'normal',
    }));

    return { success: true, messages };
  } catch (err: any) {
    console.error('[Outlook] searchEmails error:', err.message);
    return { success: false, error: err.message };
  }
}