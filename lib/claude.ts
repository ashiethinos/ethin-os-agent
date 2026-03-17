import Anthropic from '@anthropic-ai/sdk';

export const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

export const MODEL = 'claude-sonnet-4-20250514';

export const tools: Anthropic.Tool[] = [
  {
    name: 'send_email',
    description:
      'Send an email via Gmail on behalf of the user. Always show the draft to the user and get approval before calling this tool.',
    input_schema: {
      type: 'object',
      properties: {
        to: {
          type: 'string',
          description: 'Recipient email address',
        },
        subject: {
          type: 'string',
          description: 'Email subject line',
        },
        body: {
          type: 'string',
          description: 'Full email body in plain text',
        },
      },
      required: ['to', 'subject', 'body'],
    },
  },
  {
    name: 'read_thread',
    description:
      'Read a Gmail thread by thread ID to understand context before drafting a reply. Use this before writing any reply email.',
    input_schema: {
      type: 'object',
      properties: {
        thread_id: {
          type: 'string',
          description: 'The Gmail thread ID to read',
        },
      },
      required: ['thread_id'],
    },
  },
  {
    name: 'search_emails',
    description:
      'Search Gmail for emails matching a query. Use this to find relevant threads when the user mentions a topic or person.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Gmail search query e.g. "from:ravi subject:SEO report"',
        },
        max_results: {
          type: 'number',
          description: 'Maximum number of results to return. Default 5.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'schedule_followup',
    description:
      'Schedule a conditional follow-up email to be sent after N days if there is no reply to a thread.',
    input_schema: {
      type: 'object',
      properties: {
        thread_id: {
          type: 'string',
          description: 'The Gmail thread ID to monitor for replies',
        },
        days: {
          type: 'number',
          description: 'Number of days to wait before sending the follow-up',
        },
        followup_subject: {
          type: 'string',
          description: 'Subject line for the follow-up email',
        },
        followup_body: {
          type: 'string',
          description: 'Body of the follow-up email',
        },
        recipient: {
          type: 'string',
          description: 'Email address to send the follow-up to',
        },
      },
      required: ['thread_id', 'days', 'followup_subject', 'followup_body', 'recipient'],
    },
  },
  {
    name: 'get_upcoming_events',
    description:
      'Fetch upcoming events from Google Calendar for the next N days. Use this when the user asks about deadlines, schedule, or upcoming meetings.',
    input_schema: {
      type: 'object',
      properties: {
        days: {
          type: 'number',
          description: 'Number of days ahead to look for events. Default 2.',
        },
      },
      required: ['days'],
    },
  },
  {
    name: 'web_search_news',
    description:
      'Search the web for the latest industry news on a topic. Use this for morning briefings or when the user asks about recent developments.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query e.g. "digital marketing news last 24 hours"',
        },
      },
      required: ['query'],
    },
  },
];
