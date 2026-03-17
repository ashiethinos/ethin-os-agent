import OpenAI from 'openai';

export const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export const MODELS = {
  // Cost-efficient models compatible with v1/chat/completions
  planner: 'gpt-4o-mini',   // thinking / reasoning (cheaper)
  executor: 'gpt-4o-mini',  // code + actions (cheaper default)
  cheap: 'gpt-4o-mini',     // summaries, parsing
  fallback: 'gpt-4o',       // only when we really need extra quality
};

// Backwards-compatible default used across routes.
export const MODEL = MODELS.executor;

export const tools: OpenAI.Chat.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'send_email',
      description:
        'Send an email via Gmail on behalf of the user. Always show the draft to the user and get approval before calling this tool.',
      parameters: {
        type: 'object',
        properties: {
          to: { type: 'string', description: 'Recipient email address' },
          subject: { type: 'string', description: 'Email subject line' },
          body: { type: 'string', description: 'Full email body in plain text' },
        },
        required: ['to', 'subject', 'body'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_thread',
      description:
        'Read a Gmail thread by thread ID to understand context before drafting a reply. Use this before writing any reply email.',
      parameters: {
        type: 'object',
        properties: {
          thread_id: { type: 'string', description: 'The Gmail thread ID to read' },
        },
        required: ['thread_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_emails',
      description:
        'Search Gmail for emails matching a query. Use this to find relevant threads when the user mentions a topic or person.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Gmail search query e.g. "from:ravi subject:SEO report"' },
          max_results: { type: 'number', description: 'Maximum number of results to return. Default 5.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'schedule_followup',
      description:
        'Schedule a conditional follow-up email to be sent after N days if there is no reply to a thread.',
      parameters: {
        type: 'object',
        properties: {
          thread_id: { type: 'string', description: 'The Gmail thread ID to monitor' },
          days: { type: 'number', description: 'Number of days to wait before sending the follow-up' },
          followup_subject: { type: 'string', description: 'Subject line for the follow-up email' },
          followup_body: { type: 'string', description: 'Body of the follow-up email' },
          recipient: { type: 'string', description: 'Email address to send the follow-up to' },
        },
        required: ['thread_id', 'days', 'followup_subject', 'followup_body', 'recipient'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_upcoming_events',
      description:
        'Fetch upcoming events from Google Calendar for the next N days. Use this when the user asks about deadlines, schedule, or upcoming meetings.',
      parameters: {
        type: 'object',
        properties: {
          days: { type: 'number', description: 'Number of days ahead to look. Default 2.' },
        },
        required: ['days'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_search_news',
      description:
        'Search the web for the latest industry news on a topic. Use this for morning briefings or when the user asks about recent developments.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query e.g. "digital marketing news last 24 hours"' },
        },
        required: ['query'],
      },
    },
  },
];