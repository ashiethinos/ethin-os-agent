import { google } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import fs from 'fs';
import path from 'path';

// ─── OAuth Client Factory ────────────────────────────────────────────────────

export function getOAuthClient(): OAuth2Client {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID!,
    process.env.GOOGLE_CLIENT_SECRET!,
    process.env.GOOGLE_REDIRECT_URI!
  );
}

export function getAuthUrl(): string {
  const client = getOAuthClient();
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/calendar.readonly',
    ],
  });
}

// Takes the token object from iron-session and returns an authenticated client
export function getAuthenticatedClient(tokens: any): OAuth2Client {
  const client = getOAuthClient();
  client.setCredentials(tokens);
  return client;
}

// ─── Send Email ──────────────────────────────────────────────────────────────

export async function sendEmail(
  auth: OAuth2Client,
  to: string,
  subject: string,
  body: string
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const gmail = google.gmail({ version: 'v1', auth });

    // Build RFC 2822 email
    const emailLines = [
      `To: ${to}`,
      `Subject: ${subject}`,
      'Content-Type: text/plain; charset=utf-8',
      'MIME-Version: 1.0',
      '',
      body,
    ];
    const email = emailLines.join('\r\n');

    // Base64 encode (URL-safe)
    const encodedEmail = Buffer.from(email)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const res = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw: encodedEmail },
    });

    return { success: true, messageId: res.data.id ?? undefined };
  } catch (err: any) {
    console.error('[Gmail] sendEmail error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Read Thread ─────────────────────────────────────────────────────────────

export async function readThread(
  auth: OAuth2Client,
  threadId: string
): Promise<{ success: boolean; content?: string; error?: string }> {
  try {
    const gmail = google.gmail({ version: 'v1', auth });

    const res = await gmail.users.threads.get({
      userId: 'me',
      id: threadId,
      format: 'full',
    });

    const messages = res.data.messages ?? [];

    const content = messages
      .map((msg) => {
        const headers = msg.payload?.headers ?? [];
        const from = headers.find((h) => h.name === 'From')?.value ?? 'Unknown';
        const date = headers.find((h) => h.name === 'Date')?.value ?? '';
        const subject = headers.find((h) => h.name === 'Subject')?.value ?? '(no subject)';

        // Extract plain text body
        let body = '';
        const parts = msg.payload?.parts ?? [];
        const textPart = parts.find((p) => p.mimeType === 'text/plain');
        if (textPart?.body?.data) {
          body = Buffer.from(textPart.body.data, 'base64').toString('utf-8');
        } else if (msg.payload?.body?.data) {
          body = Buffer.from(msg.payload.body.data, 'base64').toString('utf-8');
        }

        return `--- Message ---\nFrom: ${from}\nDate: ${date}\nSubject: ${subject}\n\n${body.slice(0, 1000)}`;
      })
      .join('\n\n');

    return { success: true, content };
  } catch (err: any) {
    console.error('[Gmail] readThread error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Search Emails ───────────────────────────────────────────────────────────

export async function searchEmails(
  auth: OAuth2Client,
  query: string,
  maxResults = 5
): Promise<{ success: boolean; threads?: any[]; error?: string }> {
  try {
    const gmail = google.gmail({ version: 'v1', auth });

    const res = await gmail.users.threads.list({
      userId: 'me',
      q: query,
      maxResults,
    });

    const threads = res.data.threads ?? [];

    // Fetch snippet + subject for each thread
    const detailed = await Promise.all(
      threads.map(async (t) => {
        const thread = await gmail.users.threads.get({
          userId: 'me',
          id: t.id!,
          format: 'metadata',
          metadataHeaders: ['Subject', 'From', 'Date'],
        });
        const headers = thread.data.messages?.[0]?.payload?.headers ?? [];
        return {
          threadId: t.id,
          subject: headers.find((h) => h.name === 'Subject')?.value ?? '(no subject)',
          from: headers.find((h) => h.name === 'From')?.value ?? '',
          date: headers.find((h) => h.name === 'Date')?.value ?? '',
          snippet: thread.data.messages?.[0]?.snippet ?? '',
        };
      })
    );

    return { success: true, threads: detailed };
  } catch (err: any) {
    console.error('[Gmail] searchEmails error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Schedule Follow-up ──────────────────────────────────────────────────────
// Simple file-based storage for Day 1. Replace with a DB later.

const FOLLOWUPS_FILE = path.join(process.cwd(), 'data', 'followups.json');

interface FollowUp {
  id: string;
  threadId: string;
  recipient: string;
  followupSubject: string;
  followupBody: string;
  sendAfter: string; // ISO date string
  sent: boolean;
}

function readFollowups(): FollowUp[] {
  try {
    if (!fs.existsSync(FOLLOWUPS_FILE)) return [];
    return JSON.parse(fs.readFileSync(FOLLOWUPS_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function writeFollowups(followups: FollowUp[]): void {
  const dir = path.dirname(FOLLOWUPS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(FOLLOWUPS_FILE, JSON.stringify(followups, null, 2));
}

export function scheduleFollowup(
  threadId: string,
  days: number,
  recipient: string,
  followupSubject: string,
  followupBody: string
): { success: boolean; scheduledFor: string } {
  const sendAfter = new Date();
  sendAfter.setDate(sendAfter.getDate() + days);

  const followups = readFollowups();
  followups.push({
    id: Date.now().toString(),
    threadId,
    recipient,
    followupSubject,
    followupBody,
    sendAfter: sendAfter.toISOString(),
    sent: false,
  });
  writeFollowups(followups);

  return { success: true, scheduledFor: sendAfter.toISOString() };
}

// Called by the cron job — checks for pending follow-ups and sends them
export async function processPendingFollowups(auth: OAuth2Client): Promise<void> {
  const gmail = google.gmail({ version: 'v1', auth });
  const followups = readFollowups();
  const now = new Date();

  for (const fu of followups) {
    if (fu.sent || new Date(fu.sendAfter) > now) continue;

    // Check if the thread has received a reply since we scheduled this
    try {
      const thread = await gmail.users.threads.get({ userId: 'me', id: fu.threadId });
      const messages = thread.data.messages ?? [];
      const lastMessage = messages[messages.length - 1];
      const lastDate = new Date(parseInt(lastMessage.internalDate ?? '0'));
      const scheduledAt = new Date(fu.sendAfter);
      scheduledAt.setDate(scheduledAt.getDate() - /* original days */ 1);

      if (lastDate > scheduledAt) {
        // There was a reply — skip this follow-up
        fu.sent = true;
        console.log(`[FollowUp] Skipped ${fu.id} — reply detected`);
        continue;
      }
    } catch {
      // Thread check failed — send the follow-up anyway
    }

    await sendEmail(auth, fu.recipient, fu.followupSubject, fu.followupBody);
    fu.sent = true;
    console.log(`[FollowUp] Sent follow-up ${fu.id} to ${fu.recipient}`);
  }

  writeFollowups(followups);
}
