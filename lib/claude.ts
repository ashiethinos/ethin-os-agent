import OpenAI from 'openai';

export const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
  maxRetries: 3,   // ← add this line
  timeout: 30000,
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
      name: 'outlook_send_email',
      description:
        'Send an email via Outlook on behalf of the user. Always show the draft to the user and get approval before calling this tool.',
      parameters: {
        type: 'object',
        properties: {
          to: { type: 'string', description: 'Recipient email address' },
          subject: { type: 'string', description: 'Email subject line' },
          body: { type: 'string', description: 'Full email body in plain text' },
          reply_to_message_id: { type: 'string', description: 'Optional Outlook message id to reply to' },
        },
        required: ['to', 'subject', 'body'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'outlook_read_thread',
      description:
        'Read an Outlook conversation thread by conversation ID to understand context before drafting a reply.',
      parameters: {
        type: 'object',
        properties: {
          conversation_id: { type: 'string', description: 'The Outlook conversationId to read' },
        },
        required: ['conversation_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'outlook_search_emails',
      description:
        'Search Outlook emails for messages matching a query. Use this to find relevant messages when the user mentions a topic or person.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query text e.g. "SEO report Ravi"' },
          max_results: { type: 'number', description: 'Maximum number of results to return. Default 5.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'outlook_schedule_email',
      description:
        'Schedule an email (best-effort). If true scheduling is not available, saves as a draft and returns details.',
      parameters: {
        type: 'object',
        properties: {
          to: { type: 'string', description: 'Recipient email address' },
          subject: { type: 'string', description: 'Email subject line' },
          body: { type: 'string', description: 'Full email body in plain text' },
          send_at: { type: 'string', description: 'When to send (ISO or natural date string)' },
        },
        required: ['to', 'subject', 'body', 'send_at'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'teams_schedule_meeting',
      description:
        'Schedule a Teams meeting by creating a calendar event with a Teams meeting link.',
      parameters: {
        type: 'object',
        properties: {
          subject: { type: 'string', description: 'Meeting title/subject' },
          start: { type: 'string', description: 'Start date-time (ISO or natural language, IST assumed if unclear)' },
          end: { type: 'string', description: 'End date-time (ISO or natural language, IST assumed if unclear)' },
          attendees: { type: 'array', items: { type: 'string' }, description: 'Attendee emails (optional)' },
          agenda: { type: 'string', description: 'Agenda/body text (optional)' },
        },
        required: ['subject', 'start', 'end'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'resolve_contact',
      description:
        'Resolve a person by name to an email address using Microsoft People API. Use when the user references people by name (e.g. "Rahul from marketing").',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Name to resolve (can include org cues)' },
          hint: { type: 'string', description: 'Optional hint like department/team' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'teams_send_message',
      description:
        'Send a follow-up message to a person via Microsoft Teams chat.',
      parameters: {
        type: 'object',
        properties: {
          to_user_email: { type: 'string', description: 'User email (UPN) to message' },
          message: { type: 'string', description: 'Message text content' },
        },
        required: ['to_user_email', 'message'],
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
  {
    type: 'function',
    function: {
      name: 'create_task',
      description:
        'Create a task in EthinOS (stored in MongoDB). Use when the user asks to create/assign/track a task.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short task title' },
          assigned_to: { type: 'string', description: 'Person name the task is for (optional)' },
          assigned_email: { type: 'string', description: 'Person email the task is for (optional)' },
          due_date: { type: 'string', description: 'Due date/time in ISO or natural date string (optional)' },
          linked_email_id: { type: 'string', description: 'Gmail thread id or message id to link (optional)' },
          notes: { type: 'string', description: 'Extra context (optional)' },
        },
        required: ['title'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_tasks',
      description:
        'List tasks from EthinOS (stored in MongoDB). Use when the user asks what tasks exist or wants a task list.',
      parameters: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['notStarted', 'inProgress', 'completed'], description: 'Filter by status (optional)' },
          limit: { type: 'number', description: 'Max tasks to return (default 50)' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_task_status',
      description:
        'Update a task status in EthinOS (stored in MongoDB). Use when the user marks a task complete or changes its status.',
      parameters: {
        type: 'object',
        properties: {
          task_id: { type: 'string', description: 'Task id' },
          status: { type: 'string', enum: ['notStarted', 'inProgress', 'completed'], description: 'New status' },
        },
        required: ['task_id', 'status'],
      },
    },
  },
];