import { NextRequest, NextResponse } from 'next/server';
import { client, MODEL } from '@/lib/claude';

export async function POST(req: NextRequest) {
  try {
    const { industry } = await req.json();

    if (!industry) {
      return NextResponse.json({ error: 'industry is required' }, { status: 400 });
    }

    const today = new Date().toLocaleDateString('en-IN', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });

    // ── Step 1: Search Tavily ─────────────────────────────────────────────
    const searchRes = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: process.env.TAVILY_API_KEY!,
        query: `${industry} news today ${new Date().getFullYear()}`,
        search_depth: 'basic',
        max_results: 8,
        include_answer: true,
        topic: 'news',
      }),
    });

    const searchData = await searchRes.json();
    // console.log("Tavily response:", searchData);

    const rawResults = (searchData.results ?? [])
      .map((r: any, i: number) =>
        `${i + 1}. TITLE: ${r.title}\n   CONTENT: ${r.content?.slice(0, 400)}`
      )
      .join('\n\n');

    if (!rawResults) {
      return NextResponse.json({ error: 'No results found for this industry' }, { status: 404 });
    }

    // ── Step 2: GPT-4o synthesises into structured JSON ───────────────────
    const gptRes = await client.responses.create({
      model: MODEL,
      input: [
        {
          role: 'system',
          content: `You are a sharp industry analyst. Extract and synthesise the most important news stories.
You MUST respond with valid JSON only. No markdown, no backticks, no explanation. Just raw JSON.`,
        },
        {
          role: 'user',
          content: `Today is ${today}. Industry focus: "${industry}".

Here are raw news results:
${rawResults}

Respond with ONLY this JSON structure (no markdown, no backticks):
{
  "date": "${today}",
  "industry": "${industry}",
  "items": [
    {
      "headline": "Short punchy headline",
      "what": "One sentence on what happened with specific facts",
      "why": "One sentence on why it matters for this industry"
    }
  ],
  "hotTake": "One bold opinionated sentence about the biggest story"
}

Include 4-5 items. Items must be real news from the search results, not made up.`,
        },
      ],
      temperature: 0.3,
    });

    const raw = gptRes.output_text ?? '{}';

    // Strip any accidental markdown fences
    const cleaned = raw.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    return NextResponse.json(parsed);
  } catch (err: any) {
    console.error('[News API] Error:', err.message);
    return NextResponse.json(
      { error: 'Failed to fetch news', detail: err.message },
      { status: 500 }
    );
  }
}