import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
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
import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';

// ─── Session Config ───────────────────────────────────────────────────────────

const SESSION_OPTIONS = {
  password: process.env.SESSION_SECRET!,
  cookieName: 'ethinos_session',
  cookieOptions: {
    secure: process.env.NODE_ENV === 'production',
  },
};

// ─── Tool Executor ────────────────────────────────────────────────────────────
// Maps Claude's tool_use calls to actual functions.
// Returns a string result that gets fed back to Claude.

async function executeTool(
  toolName: string,
  toolInput: Record<string, any>,
  session: any
): Promise<string> {
  const auth = session.tokens ? getAuthenticatedClient(session.tokens) : null;

  switch (toolName) {
    // ── Gmail: Send Email ──────────────────────────────────────────────────
    case 'send_email': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Gmail first.' });
      const result = await sendEmail(auth, toolInput.to, toolInput.subject, toolInput.body);
      return JSON.stringify(result);
    }

    // ── Gmail: Read Thread ─────────────────────────────────────────────────
    case 'read_thread': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Gmail first.' });
      const result = await readThread(auth, toolInput.thread_id);
      return JSON.stringify(result);
    }

    // ── Gmail: Search Emails ───────────────────────────────────────────────
    case 'search_emails': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Gmail first.' });
      const result = await searchEmails(auth, toolInput.query, toolInput.max_results ?? 5);
      return JSON.stringify(result);
    }

    // ── Gmail: Schedule Follow-up ──────────────────────────────────────────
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

    // ── Calendar: Upcoming Events ──────────────────────────────────────────
    case 'get_upcoming_events': {
      if (!auth) return JSON.stringify({ error: 'Not authenticated. Please connect Google first.' });
      const result = await getUpcomingEvents(auth, toolInput.days ?? 2);
      // Return the pre-formatted string so Claude can summarise it directly
      return result.formatted ?? JSON.stringify(result);
    }

    // ── Web: News Search ───────────────────────────────────────────────────
    case 'web_search_news': {
      // Uses Claude's built-in web_search capability via a sub-call
      // This keeps the news search clean and separate from the main loop
      const searchResponse = await client.messages.create({
        model: MODEL,
        max_tokens: 1024,
        tools: [{ type: 'web_search_20250305', name: 'web_search' } as any],
        messages: [
          {
            role: 'user',
            content: `Search for: ${toolInput.query}. Return a concise summary of the top 5 results with headlines and key points.`,
          },
        ],
      });

      const textBlocks = searchResponse.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('\n');

      return textBlocks || 'No results found.';
    }

    default:
      return JSON.stringify({ error: `Unknown tool: ${toolName}` });
  }
}

// ─── Main Agent Loop ──────────────────────────────────────────────────────────
// Implements the agentic loop:
// User message → Claude → (tool call → result → Claude) × N → Final response

async function runAgentLoop(
  messages: Anthropic.MessageParam[],
  session: any
): Promise<{ response: string; toolsUsed: string[] }> {
  const toolsUsed: string[] = [];
  let currentMessages = [...messages];
  const MAX_ITERATIONS = 8; // Safety limit

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools,
      messages: currentMessages,
    });

    // ── Case 1: Claude is done — return the final text response ────────────
    if (response.stop_reason === 'end_turn') {
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('\n');
      return { response: text, toolsUsed };
    }

    // ── Case 2: Claude wants to use tools ──────────────────────────────────
    if (response.stop_reason === 'tool_use') {
      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use'
      );

      if (toolUseBlocks.length === 0) break;

      // Add Claude's response (including tool_use blocks) to history
      currentMessages.push({
        role: 'assistant',
        content: response.content,
      });

      // Execute each tool and collect results
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const toolUse of toolUseBlocks) {
        toolsUsed.push(toolUse.name);
        console.log(`[Agent] Executing tool: ${toolUse.name}`, toolUse.input);

        const result = await executeTool(
          toolUse.name,
          toolUse.input as Record<string, any>,
          session
        );

        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: result,
        });
      }

      // Feed tool results back to Claude
      currentMessages.push({
        role: 'user',
        content: toolResults,
      });

      // Continue loop — Claude will process results and either respond or call more tools
      continue;
    }

    // ── Case 3: Unexpected stop reason ────────────────────────────────────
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
    const { messages } = body as { messages: Anthropic.MessageParam[] };

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: 'messages array is required' }, { status: 400 });
    }

    // Load session to get OAuth tokens
    const session = await getIronSession(await cookies(), SESSION_OPTIONS);

    // Run the agent loop
    const { response, toolsUsed } = await runAgentLoop(messages, session);

    return NextResponse.json({
      response,
      toolsUsed,
    });
  } catch (err: any) {
    console.error('[Agent Route] Error:', err.message);
    return NextResponse.json(
      { error: 'Agent encountered an error.', detail: err.message },
      { status: 500 }
    );
  }
}