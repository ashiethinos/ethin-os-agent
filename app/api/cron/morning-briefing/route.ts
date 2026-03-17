import { NextRequest, NextResponse } from 'next/server';
import { client, MODEL } from '@/lib/claude';
import { sendEmail, getAuthenticatedClient } from '@/lib/gmail';
import { getSession } from '@/lib/session';

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
    }
  }

  try {
    console.log('[Cron] Morning briefing started');

    const today = new Date().toLocaleDateString('en-IN', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });

    // ── Step 1: Fetch raw news via Tavily ─────────────────────────────────
    const searchRes = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: process.env.TAVILY_API_KEY!,
        query: 'digital marketing AI tools Google Ads Meta Ads SEO MarTech news last 24 hours',
        search_depth: 'basic',
        max_results: 8,
        include_answer: true,
        topic: 'news',
      }),
    });

    const searchData = await searchRes.json();

    const rawResults = (searchData.results ?? [])
      .map((r: any, i: number) => `${i + 1}. ${r.title}\n   ${r.content?.slice(0, 400)}\n   URL: ${r.url}`)
      .join('\n\n');

    // ── Step 2: Ask the model to synthesise into a briefing ──────────────
    const briefingRes = await client.chat.completions.create({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content:
            'You are a sharp industry analyst for a digital marketing agency in India. Be specific, punchy, and opinionated.',
        },
        {
          role: 'user',
          content: `Today is ${today}. Based on these news results, write a morning briefing for Ashi Singh, Tech & Analytics Manager at Ethinos Digital Marketing Agency.

RAW NEWS:
${rawResults}

Format exactly like this:

BRIEFING_START
DATE: ${today}

1. [Headline]
WHAT: [1 sentence — specific facts, numbers, company names]
WHY: [1 sentence — why this matters for a digital marketing agency]

2. [Headline]
WHAT: ...
WHY: ...

3. [Headline]
WHAT: ...
WHY: ...

4. [Headline]
WHAT: ...
WHY: ...

5. [Headline]
WHAT: ...
WHY: ...

HOT_TAKE: [One bold, opinionated sentence about the biggest story]
BRIEFING_END`,
        },
      ],
      temperature: 0.4,
    });

    const rawBriefing = briefingRes.choices[0]?.message?.content?.trim() ?? '';

    // ── Step 3: Send email ─────────────────────────────────────────────────
    const session = await getSession();
    if (session.tokens?.access_token && session.userEmail) {
      const auth = getAuthenticatedClient(session.tokens);

      const match = rawBriefing.match(/BRIEFING_START([\s\S]*?)BRIEFING_END/);
      const content = match ? match[1].trim() : rawBriefing;

      await sendEmail(
        auth,
        session.userEmail,
        `🌅 EthinOS Morning Briefing — ${today}`,
        `EthinOS Morning Briefing — ${today}\n${'─'.repeat(50)}\n\n${content}\n\n${'─'.repeat(50)}\nDelivered by EthinOS · Your AI Chief of Staff`
      );
      console.log(`[Cron] Briefing sent to ${session.userEmail}`);
    }

    return NextResponse.json({ success: true, date: today, briefing: rawBriefing });
  } catch (err: any) {
    console.error('[Cron] Morning briefing failed:', err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}