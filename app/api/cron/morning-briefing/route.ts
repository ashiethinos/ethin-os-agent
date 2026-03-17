import { NextRequest, NextResponse } from 'next/server';
import { client, MODEL } from '@/lib/claude';
import { sendEmail, getAuthenticatedClient } from '@/lib/gmail';
import { getSession } from '@/lib/session';
import Anthropic from '@anthropic-ai/sdk';

// ─── POST /api/cron/morning-briefing ─────────────────────────────────────────
// Called at 8:00 AM daily by Vercel Cron (configured in vercel.json)
// 1. Uses Claude with web_search to find latest digital marketing news
// 2. Formats it as a punchy digest
// 3. Emails it to the authenticated user
// 4. Stores it so the dashboard can display it without re-fetching

export async function GET(req: NextRequest) {
  // Vercel Cron authenticates with a secret header in production
  if (process.env.NODE_ENV === 'production') {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
    }
  }

  try {
    console.log('[Cron] Morning briefing started');

    // ── Step 1: Search for news using Claude + web_search ─────────────────
    const today = new Date().toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const searchResponse = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      tools: [{ type: 'web_search_20250305', name: 'web_search' } as any],
      system: `You are a sharp industry analyst for a digital marketing agency in India.
Your job is to find and summarise the most important news from the last 24 hours.
Always search for real, current news. Be specific — include company names, numbers, and real events.`,
      messages: [
        {
          role: 'user',
          content: `Today is ${today}. Search for the top 5 most important news stories from the last 24 hours in these areas:
- Digital marketing & performance marketing
- AI tools for marketers (ChatGPT, Claude, Gemini updates)
- Google Ads, Meta Ads, programmatic advertising
- SEO and search engine updates
- MarTech industry news

For each story return:
1. A punchy headline
2. What happened (1 sentence, specific facts)
3. Why it matters for a digital marketing agency (1 sentence)

End with one bold hot take — an opinionated, slightly spicy sentence about the biggest story.

Format your final response exactly like this:

BRIEFING_START
DATE: ${today}

1. [Headline]
WHAT: [what happened]
WHY: [why it matters]

2. [Headline]
WHAT: [what happened]
WHY: [why it matters]

3. [Headline]
WHAT: [what happened]
WHY: [why it matters]

4. [Headline]
WHAT: [what happened]
WHY: [why it matters]

5. [Headline]
WHAT: [what happened]
WHY: [why it matters]

HOT_TAKE: [your spicy one-liner]
BRIEFING_END`,
        },
      ],
    });

    // Extract the text from Claude's response
    const rawBriefing = searchResponse.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n');

    // ── Step 2: Parse and format as HTML email ────────────────────────────
    const htmlEmail = formatBriefingAsHtml(rawBriefing, today);
    const plainText = formatBriefingAsPlainText(rawBriefing, today);

    // ── Step 3: Send email if user is authenticated ───────────────────────
    const session = await getSession();
    if (session.tokens?.access_token && session.userEmail) {
      const auth = getAuthenticatedClient(session.tokens);
      await sendEmail(
        auth,
        session.userEmail,
        `🌅 EthinOS Morning Briefing — ${today}`,
        plainText
      );
      console.log(`[Cron] Morning briefing sent to ${session.userEmail}`);
    } else {
      console.log('[Cron] No authenticated user — skipping email send');
    }

    // ── Step 4: Return the briefing so the dashboard can cache it ─────────
    return NextResponse.json({
      success: true,
      date: today,
      briefing: rawBriefing,
      htmlEmail,
    });
  } catch (err: any) {
    console.error('[Cron] Morning briefing failed:', err.message);
    return NextResponse.json(
      { error: 'Morning briefing failed', detail: err.message },
      { status: 500 }
    );
  }
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatBriefingAsPlainText(raw: string, date: string): string {
  // Extract content between markers
  const match = raw.match(/BRIEFING_START([\s\S]*?)BRIEFING_END/);
  const content = match ? match[1].trim() : raw;

  return `EthinOS Morning Briefing — ${date}
${'─'.repeat(50)}

${content}

${'─'.repeat(50)}
Delivered by EthinOS · Your AI Chief of Staff
`;
}

function formatBriefingAsHtml(raw: string, date: string): string {
  const match = raw.match(/BRIEFING_START([\s\S]*?)BRIEFING_END/);
  const content = match ? match[1].trim() : raw;

  // Parse individual stories
  const stories = content
    .split(/\n\n(?=\d+\.)/)
    .filter((s) => s.match(/^\d+\./))
    .map((story) => {
      const headline = story.match(/^\d+\.\s*(.+)/)?.[1] ?? '';
      const what = story.match(/WHAT:\s*(.+)/)?.[1] ?? '';
      const why = story.match(/WHY:\s*(.+)/)?.[1] ?? '';
      return { headline, what, why };
    });

  const hotTake = content.match(/HOT_TAKE:\s*(.+)/)?.[1] ?? '';

  const storiesHtml = stories
    .map(
      (s, i) => `
    <div style="margin-bottom:20px;padding:16px;background:#f8f9fa;border-radius:10px;border-left:3px solid #1a73e8;">
      <p style="margin:0 0 8px;font-size:15px;font-weight:600;color:#1a1a1a;">${i + 1}. ${s.headline}</p>
      <p style="margin:0 0 4px;font-size:13px;color:#555;"><strong>What happened:</strong> ${s.what}</p>
      <p style="margin:0;font-size:13px;color:#555;"><strong>Why it matters:</strong> ${s.why}</p>
    </div>`
    )
    .join('');

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f0f2f5;">
  <div style="max-width:600px;margin:24px auto;background:white;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    
    <!-- Header -->
    <div style="background:#1a73e8;padding:28px 32px;">
      <p style="margin:0 0 4px;font-size:12px;color:rgba(255,255,255,0.7);text-transform:uppercase;letter-spacing:1px;">EthinOS · AI Chief of Staff</p>
      <h1 style="margin:0;font-size:22px;color:white;font-weight:700;">🌅 Morning Briefing</h1>
      <p style="margin:6px 0 0;font-size:13px;color:rgba(255,255,255,0.8);">${date}</p>
    </div>
    
    <!-- Stories -->
    <div style="padding:28px 32px;">
      <p style="margin:0 0 20px;font-size:13px;color:#888;">Top 5 stories in digital marketing & MarTech</p>
      ${storiesHtml}
      
      <!-- Hot Take -->
      ${hotTake ? `
      <div style="margin-top:24px;padding:16px 20px;background:#fff8e1;border-radius:10px;border-left:3px solid #f59e0b;">
        <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#b45309;text-transform:uppercase;letter-spacing:0.5px;">🔥 Hot Take</p>
        <p style="margin:0;font-size:14px;color:#1a1a1a;font-style:italic;">${hotTake}</p>
      </div>` : ''}
    </div>
    
    <!-- Footer -->
    <div style="padding:16px 32px;background:#f8f9fa;border-top:1px solid #eee;">
      <p style="margin:0;font-size:11px;color:#aaa;text-align:center;">Delivered by EthinOS · Ethinos Digital Marketing Agency</p>
    </div>
  </div>
</body>
</html>`;
}