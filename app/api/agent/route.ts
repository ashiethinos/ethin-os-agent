import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { client, tools, MODEL } from '@/lib/claude';
import { SYSTEM_PROMPT } from '@/prompts/system';
import {
  sendEmail,
  readThread,
  searchEmails,
  scheduleFollowup,
  getAuthenticatedClient,
} from '@/lib/gmail';
import { getUpcomingEvents } from '@/lib/calendar';
import { getSession } from '@/lib/session';

// ─── Tool Executor ────────────────────────────────────────────────────────────

async function executeTool(
  toolName: string,
  toolInput: Record<string, any>,
  session: any
): Promise<string> {
  const auth = session.tokens ? getAuthenticatedClient(session.tokens) : null;

  switch (toolName) {
    case 'send_email': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Gmail first.' });
      const result = await sendEmail(auth, toolInput.to, toolInput.subject, toolInput.body);
      return JSON.stringify(result);
    }

    case 'read_thread': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Gmail first.' });
      const result = await readThread(auth, toolInput.thread_id);
      return JSON.stringify(result);
    }

    case 'search_emails': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Gmail first.' });
      const result = await searchEmails(auth, toolInput.query, toolInput.max_results ?? 5);
      return JSON.stringify(result);
    }

    case 'schedule_followup': {
      const result = scheduleFollowup(
        toolInput.thread_id,
        toolInput.days,
        toolInput.recipient,
        toolInput.followup_subject,
        toolInput.followup_body
      );
      return JSON.stringify(result);
    }

    case 'get_upcoming_events': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Google first.' });
      const result = await getUpcomingEvents(auth, toolInput.days ?? 2);
      return result.formatted ?? JSON.stringify(result);
    }

    case 'web_search_news': {
      // Uses Tavily search API — free tier at tavily.com (1000 searches/month)
      // Sign up at tavily.com, get API key, add TAVILY_API_KEY to .env.local
      try {
        const res = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: process.env.TAVILY_API_KEY!,
            query: toolInput.query,
            search_depth: 'basic',
            max_results: 5,
            include_answer: true,
          }),
        });
        const data = await res.json();

        // Format results as readable text for GPT to summarise
        const results = (data.results ?? [])
          .map((r: any, i: number) => `${i + 1}. ${r.title}\n   ${r.content?.slice(0, 300)}`)
          .join('\n\n');

        return data.answer
          ? `Summary: ${data.answer}\n\nSources:\n${results}`
          : results || 'No results found.';
      } catch (err: any) {
        return `Search failed: ${err.message}`;
      }
    }

    default:
      return JSON.stringify({ error: `Unknown tool: ${toolName}` });
  }
}

// ─── Main Agent Loop ──────────────────────────────────────────────────────────
// OpenAI's tool_use pattern:
// finish_reason === 'tool_calls' → execute tools → append results → call again
// finish_reason === 'stop'       → return final text

async function runAgentLoop(
  messages: OpenAI.Chat.ChatCompletionMessageParam[],
  session: any
): Promise<{ response: string; toolsUsed: string[] }> {
  function parseToolArguments(args: unknown): Record<string, any> {
    if (args == null) return {};
    if (typeof args === 'object') return args as Record<string, any>;
    if (typeof args !== 'string') return {};

    const trimmed = args.trim();
    if (!trimmed) return {};

    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
    } catch (e: any) {
      console.warn('[Agent] Failed to parse tool arguments, using empty object.', {
        error: e?.message ?? String(e),
        argsPreview: trimmed.slice(0, 500),
      });
      return {};
    }
  }

  const toolsUsed: string[] = [];
  let currentMessages = [...messages];
  const MAX_ITERATIONS = 8;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const response = await client.chat.completions.create({
      model: MODEL,
      messages: currentMessages,
      tools,
      tool_choice: 'auto',
    });

    const choice = response.choices[0];
    const message = choice.message;

    // ── Case 1: Final response — no more tool calls ────────────────────────
    if (choice.finish_reason === 'stop') {
      return {
        response: message.content ?? '',
        toolsUsed,
      };
    }

    // ── Case 2: GPT wants to call tools ───────────────────────────────────
    if (choice.finish_reason === 'tool_calls' && message.tool_calls) {
      // Append GPT's assistant message (with tool_calls) to history
      currentMessages.push(message);

      // Execute each tool call and append results
      for (const toolCall of message.tool_calls) {
        if (toolCall.type !== 'function') {
          console.warn('[Agent] Skipping unsupported tool call type.', { type: toolCall.type });
          continue;
        }

        const toolName = toolCall.function.name;
        const toolInput = parseToolArguments(toolCall.function.arguments);

        toolsUsed.push(toolName);
        console.log(`[Agent] Executing tool: ${toolName}`, toolInput);

        const result = await executeTool(toolName, toolInput, session);

        // OpenAI requires tool results in this exact shape
        currentMessages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: result,
        });
      }

      // Continue loop — GPT will process results and respond
      continue;
    }

    // ── Case 3: Unexpected finish reason ──────────────────────────────────
    break;
  }

  return {
    response: 'I reached the maximum number of steps. Please try rephrasing your request.',
    toolsUsed,
  };
}

// ─── POST /api/agent ──────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { messages } = body as {
      messages: Array<{ role: 'user' | 'assistant'; content: string }>;
    };

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: 'messages array is required' }, { status: 400 });
    }

    const session = await getSession();

    // Prepend system prompt as OpenAI system message
    const openAiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...messages,
    ];

    const { response, toolsUsed } = await runAgentLoop(openAiMessages, session);

    return NextResponse.json({ response, toolsUsed });
  } catch (err: any) {
    console.error('[Agent Route] Error:', err.message);
    return NextResponse.json(
      { error: 'Agent encountered an error.', detail: err.message },
      { status: 500 }
    );
  }
}