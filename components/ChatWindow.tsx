'use client';

import { useState, useRef, useEffect } from 'react';
import ConfirmEmailModal from './ConfirmEmailModal';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: string[];
  timestamp: Date;
}

interface PendingEmail {
  to: string;
  subject: string;
  body: string;
}

// ─── Tool Label Map ───────────────────────────────────────────────────────────

const TOOL_LABELS: Record<string, string> = {
  send_email: '📧 Sending email',
  read_thread: '📬 Reading thread',
  search_emails: '🔍 Searching Gmail',
  schedule_followup: '⏰ Scheduling follow-up',
  get_upcoming_events: '📅 Checking calendar',
  web_search_news: '🌐 Searching the web',
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function ChatWindow() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hi Ashi 👋 I'm EthinOS, your AI Chief of Staff.\n\nI can send emails, check your calendar, follow up with your team, and bring you the morning news digest.\n\nWhat would you like me to do?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [pendingEmail, setPendingEmail] = useState<PendingEmail | null>(null);
  const [pendingMessages, setPendingMessages] = useState<any[] | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // ── Build message history for the API ──────────────────────────────────────

  function buildApiMessages(userText: string) {
    const history = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));
    return [...history, { role: 'user', content: userText }];
  }

  // ── Send message ───────────────────────────────────────────────────────────

  async function sendMessage(overrideInput?: string) {
    const text = (overrideInput ?? input).trim();
    if (!text || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setLoadingStep('Thinking...');

    const apiMessages = buildApiMessages(text);

    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error ?? 'Agent error');

      // ── Check if response contains a draft email awaiting approval ─────
      const draftMatch = parseDraftEmail(data.response);
      if (draftMatch) {
        setPendingEmail(draftMatch);
        setPendingMessages(apiMessages);
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.response,
        toolsUsed: data.toolsUsed ?? [],
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: any) {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Something went wrong: ${err.message}. Please try again.`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setLoadingStep('');
      inputRef.current?.focus();
    }
  }

  // ── Parse draft email from Claude's response ───────────────────────────────
  // Looks for the standard draft format defined in the system prompt

  function parseDraftEmail(text: string): PendingEmail | null {
    const toMatch = text.match(/To:\s*(.+)/i);
    const subjectMatch = text.match(/Subject:\s*(.+)/i);
    const bodyMatch = text.match(/---\n([\s\S]+?)\n---/);

    if (toMatch && subjectMatch && bodyMatch) {
      return {
        to: toMatch[1].trim(),
        subject: subjectMatch[1].trim(),
        body: bodyMatch[1].trim(),
      };
    }
    return null;
  }

  // ── Handle email confirmed ─────────────────────────────────────────────────

  async function handleEmailConfirmed(edited: PendingEmail) {
    setPendingEmail(null);

    const confirmMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: `Yes, send it. To: ${edited.to}, Subject: ${edited.subject}`,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, confirmMessage]);
    setIsLoading(true);
    setLoadingStep('Sending email...');

    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            ...(pendingMessages ?? []),
            {
              role: 'user',
              content: `Confirmed. Please send the email now. To: ${edited.to}, Subject: ${edited.subject}, Body: ${edited.body}`,
            },
          ],
        }),
      });

      const data = await res.json();

      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: data.response,
          toolsUsed: data.toolsUsed ?? [],
          timestamp: new Date(),
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `Failed to send: ${err.message}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
      setLoadingStep('');
      setPendingMessages(null);
    }
  }

  // ── Handle email cancelled ─────────────────────────────────────────────────

  function handleEmailCancelled() {
    setPendingEmail(null);
    setPendingMessages(null);
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        role: 'assistant',
        content: "No problem — email not sent. Would you like me to edit the draft or discard it?",
        timestamp: new Date(),
      },
    ]);
  }

  // ── Handle Enter key ───────────────────────────────────────────────────────

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  // ── Quick prompts ──────────────────────────────────────────────────────────

  const quickPrompts = [
    "What's on my calendar today?",
    'Give me my morning briefing',
    'Draft a follow-up to the design team',
    'Check if anyone owes me a reply',
  ];

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100">
        <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-semibold">
          E
        </div>
        <div>
          <p className="text-sm font-medium text-gray-900">EthinOS</p>
          <p className="text-xs text-gray-400">AI Chief of Staff</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-green-400"></span>
          <span className="text-xs text-gray-400">Online</span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
              E
            </div>
            <div className="bg-gray-50 border border-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 max-w-xs">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:0ms]"></span>
                  <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:150ms]"></span>
                  <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:300ms]"></span>
                </div>
                {loadingStep && (
                  <span className="text-xs text-gray-400">{loadingStep}</span>
                )}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick prompts — shown only when no conversation yet */}
      {messages.length === 1 && (
        <div className="px-5 pb-3">
          <p className="text-xs text-gray-400 mb-2">Try asking:</p>
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((p) => (
              <button
                key={p}
                onClick={() => sendMessage(p)}
                className="text-xs px-3 py-1.5 rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="px-5 pb-5 pt-3 border-t border-gray-100">
        <div className="flex items-end gap-3 bg-gray-50 rounded-2xl border border-gray-200 px-4 py-3 focus-within:border-blue-300 focus-within:bg-white transition-colors">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tell me what to do..."
            rows={1}
            className="flex-1 bg-transparent text-sm text-gray-800 placeholder-gray-400 resize-none outline-none max-h-32 leading-relaxed"
            style={{ minHeight: '24px' }}
          />
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || isLoading}
            className="w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 flex items-center justify-center transition-colors flex-shrink-0"
          >
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
        <p className="text-xs text-gray-400 mt-2 text-center">
          Press Enter to send · Shift+Enter for new line
        </p>
      </div>

      {/* Confirm Email Modal */}
      {pendingEmail && (
        <ConfirmEmailModal
          email={pendingEmail}
          onConfirm={handleEmailConfirmed}
          onCancel={handleEmailCancelled}
        />
      )}
    </div>
  );
}

// ─── Message Bubble ───────────────────────────────────────────────────────────

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user';

  return (
    <div className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      {/* Avatar */}
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-semibold flex-shrink-0 mt-0.5">
          E
        </div>
      )}

      <div className={`flex flex-col gap-1 max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
        {/* Tool badges */}
        {!isUser && message.toolsUsed && message.toolsUsed.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-1">
            {[...new Set(message.toolsUsed)].map((tool) => (
              <span
                key={tool}
                className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-100"
              >
                {TOOL_LABELS[tool] ?? tool}
              </span>
            ))}
          </div>
        )}

        {/* Bubble */}
        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
            isUser
              ? 'bg-blue-600 text-white rounded-tr-sm'
              : 'bg-gray-50 text-gray-800 border border-gray-100 rounded-tl-sm'
          }`}
        >
          {message.content}
        </div>

        {/* Timestamp */}
        <span className="text-xs text-gray-400 px-1">
          {message.timestamp.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          })}
        </span>
      </div>
    </div>
  );
}
