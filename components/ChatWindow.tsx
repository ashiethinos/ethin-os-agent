'use client';

import { useState, useRef, useEffect } from 'react';
import ConfirmEmailModal from './ConfirmEmailModal';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: string[];
  timestamp: Date;
}

interface PendingEmail { to: string; subject: string; body: string; }

const TOOL_LABELS: Record<string, string> = {
  outlook_send_email: '📧 Sending email (Outlook)',
  outlook_read_thread: '📬 Reading conversation (Outlook)',
  outlook_search_emails: '🔍 Searching email (Outlook)',
  outlook_schedule_email: '⏰ Scheduling email (draft)',
  resolve_contact: '👤 Resolving contact',
  teams_send_message: '💬 Sending Teams message',
  teams_schedule_meeting: '🗓️ Scheduling Teams meeting',
  web_search_news: '🌐 Searching web',
  create_task: '✅ Creating task',
  list_tasks: '🧾 Listing tasks',
  update_task_status: '✍️ Updating task',
};

const QUICK_PROMPTS = [
  "What's on my calendar today?",
  'Give me my morning briefing',
  'Draft a follow-up to the design team',
  'Check if anyone owes me a reply',
];

export default function ChatWindow() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: "Hi Ashi 👋 I'm EthinOS, your AI Chief of Staff.\n\nI can send emails, check your calendar, follow up with your team, and bring you the morning news digest.\n\nWhat would you like me to do?",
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    const handler = (e: Event) => {
      const prompt = (e as CustomEvent).detail;
      sendMessage(prompt);
    };
    window.addEventListener('ethinos:quickprompt', handler);
    return () => window.removeEventListener('ethinos:quickprompt', handler);
  }, []);

  function buildApiMessages(userText: string) {
    const history = messages.filter(m => m.id !== 'welcome').map(m => ({ role: m.role, content: m.content }));
    return [...history, { role: 'user', content: userText }];
  }

  async function sendMessage(overrideInput?: string) {
    const text = (overrideInput ?? input).trim();
    if (!text || isLoading) return;

    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'user', content: text, timestamp: new Date() }]);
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

      const draftMatch = parseDraftEmail(data.response);
      if (draftMatch) { setPendingEmail(draftMatch); setPendingMessages(apiMessages); }

      setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', content: data.response, toolsUsed: data.toolsUsed ?? [], timestamp: new Date() }]);
    } catch (err: any) {
      setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', content: `Something went wrong: ${err.message}`, timestamp: new Date() }]);
    } finally {
      setIsLoading(false);
      setLoadingStep('');
      inputRef.current?.focus();
    }
  }

  function parseDraftEmail(text: string): PendingEmail | null {
    // The agent should output email drafts like:
    // ---
    // To: someone@domain.com
    // Subject: ...
    //
    // Body...
    // ---
    const blockMatch = text.match(/---\s*\n([\s\S]*?)\n---/);
    if (!blockMatch) return null;

    const block = blockMatch[1].replace(/\r/g, '');
    const lines = block.split('\n');

    const toLineIndex = lines.findIndex(l => /^To:\s*/i.test(l));
    const subjectLineIndex = lines.findIndex(l => /^Subject:\s*/i.test(l));
    if (toLineIndex === -1 || subjectLineIndex === -1) return null;

    const to = lines[toLineIndex].replace(/^To:\s*/i, '').trim();
    const subject = lines[subjectLineIndex].replace(/^Subject:\s*/i, '').trim();

    // Body is everything after Subject line.
    let body = lines.slice(subjectLineIndex + 1).join('\n').trim();

    // Some agent outputs accidentally include extra "MESSAGE / To / Subject" headers in the body.
    body = body.replace(/^\s*MESSAGE\s*\n?/i, '');
    body = body.replace(/^\s*To:\s*.*\n?/i, '');
    body = body.replace(/^\s*Subject:\s*.*\n?/i, '');

    return { to, subject, body: body.trim() };
  }

  async function handleEmailConfirmed(edited: PendingEmail) {
    setPendingEmail(null);
    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'user', content: 'Yes, send it.', timestamp: new Date() }]);
    setIsLoading(true); setLoadingStep('Sending email...');
    try {
      const res = await fetch('/api/agent', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [...(pendingMessages ?? []), { role: 'user', content: `Confirmed. Send the email now. To: ${edited.to}, Subject: ${edited.subject}, Body: ${edited.body}` }] }),
      });
      const data = await res.json();
      setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', content: data.response, toolsUsed: data.toolsUsed ?? [], timestamp: new Date() }]);
    } catch (err: any) {
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'assistant', content: `Failed to send: ${err.message}`, timestamp: new Date() }]);
    } finally { setIsLoading(false); setLoadingStep(''); setPendingMessages(null); }
  }

  function handleEmailCancelled() {
    setPendingEmail(null); setPendingMessages(null);
    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'assistant', content: "No problem — email not sent. Would you like to edit the draft or discard it?", timestamp: new Date() }]);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700&family=DM+Sans:wght@300;400;500&family=DM+Mono:wght@400;500&display=swap');

        .cw {
          display: flex;
          flex-direction: column;
          height: 100%;
          font-family: 'DM Sans', sans-serif;
          color: #111827;
          position: relative;
          overflow: hidden;
          background: #F9FAFB;
        }

        /* ── MESSAGES ── */
        .cw-msgs {
          flex: 1;
          overflow-y: auto;
          padding: 16px 16px 6px;
          display: flex;
          flex-direction: column;
          gap: 14px;
          scrollbar-width: thin;
          scrollbar-color: rgba(156,163,175,0.5) transparent;
        }

        .cw-msgs::-webkit-scrollbar { width: 4px; }
        .cw-msgs::-webkit-scrollbar-thumb { background: rgba(156,163,175,0.7); border-radius: 999px; }

        /* ── ROW ── */
        .mrow {
          display: flex;
          gap: 10px;
          align-items: flex-start;
          animation: popIn 0.3s cubic-bezier(0.34,1.56,0.64,1) both;
        }

        .mrow.user { flex-direction: row-reverse; }

        @keyframes popIn {
          from { opacity: 0; transform: translateY(10px) scale(0.96); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }

        /* ── AVATAR ── */
        .av {
          width: 28px; height: 28px;
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          font-size: 11px; font-weight: 700;
          flex-shrink: 0; margin-top: 2px;
          font-family: 'Syne', sans-serif;
        }

        .av.agent {
          background: #111827;
          color: #F9FAFB;
          box-shadow: 0 0 0 2px rgba(17,24,39,0.06);
        }

        .av.user-av {
          background: #2563EB;
          color: #F9FAFB;
          box-shadow: 0 0 0 2px rgba(37,99,235,0.16);
        }

        /* ── BUBBLE BODY ── */
        .mbody { display: flex; flex-direction: column; gap: 4px; max-width: 80%; }
        .mrow.user .mbody { align-items: flex-end; }

        .tool-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 4px; }

        .tool-tag {
          font-size: 10px;
          padding: 2px 8px;
          border-radius: 999px;
          background: #EFF6FF;
          color: #1D4ED8;
          border: 1px solid #BFDBFE;
          font-weight: 500;
          animation: tagIn 0.2s ease both;
        }

        @keyframes tagIn {
          from { opacity: 0; transform: scale(0.8); }
          to   { opacity: 1; transform: scale(1); }
        }

        .bubble {
          padding: 11px 14px;
          border-radius: 14px;
          font-size: 13px;
          line-height: 1.65;
          word-break: break-word;
        }

        .bubble .md { white-space: pre-wrap; }
        .bubble .md > *:first-child { margin-top: 0; }
        .bubble .md > *:last-child { margin-bottom: 0; }
        .bubble .md p { margin: 0 0 10px; }
        .bubble .md ul, .bubble .md ol { margin: 0 0 10px 18px; padding: 0; }
        .bubble .md li { margin: 3px 0; }
        .bubble .md strong { font-weight: 800; }
        .bubble .md a { color: inherit; text-decoration: underline; }
        .bubble .md code {
          font-family: 'DM Mono', monospace;
          font-size: 12px;
          background: rgba(17,24,39,0.06);
          border: 1px solid rgba(17,24,39,0.10);
          padding: 1px 6px;
          border-radius: 8px;
        }
        .bubble .md pre {
          background: rgba(17,24,39,0.06);
          border: 1px solid rgba(17,24,39,0.10);
          border-radius: 12px;
          padding: 10px;
          overflow: auto;
          margin: 0 0 10px;
        }
        .bubble .md pre code {
          background: transparent;
          border: none;
          padding: 0;
        }

        .bubble.agent {
          background: #F3F4F6;
          border: 1px solid #E5E7EB;
          border-radius: 4px 14px 14px 14px;
          color: #111827;
        }

        .bubble.user-b {
          background: #2563EB;
          color: #FFFFFF;
          border-radius: 14px 4px 14px 14px;
          box-shadow: 0 4px 14px rgba(37,99,235,0.35);
        }

        .mtime {
          font-size: 10px;
          color: #9CA3AF;
          padding: 0 4px;
          font-family: 'DM Mono', monospace;
        }

        /* ── TYPING ── */
        .typing-row {
          display: flex; gap: 10px; align-items: flex-start;
          animation: popIn 0.2s ease both;
        }

        .typing-bub {
          background: #F3F4F6;
          border: 1px solid #E5E7EB;
          border-radius: 4px 14px 14px 14px;
          padding: 12px 16px;
          display: flex; align-items: center; gap: 10px;
          backdrop-filter: blur(10px);
        }

        .typing-dots { display: flex; gap: 5px; align-items: center; }

        .tdot {
          width: 5px; height: 5px; border-radius: 50%;
          animation: tdBounce 1.2s ease infinite;
        }

        .tdot:nth-child(1) { background: #2563EB; }
        .tdot:nth-child(2) { background: #10B981; animation-delay: 0.15s; }
        .tdot:nth-child(3) { background: #F59E0B; animation-delay: 0.3s; }

        @keyframes tdBounce {
          0%,60%,100% { transform: translateY(0); opacity: 0.5; }
          30% { transform: translateY(-6px); opacity: 1; }
        }

        .tlabel {
          font-size: 11px;
          color: #6B7280;
          font-family: 'DM Mono', monospace;
        }

        /* ── QUICK CHIPS ── */
        .quick-area {
          padding: 0 16px 10px;
          display: flex; flex-wrap: wrap; gap: 6px;
        }

        .quick-label {
          width: 100%;
          font-size: 9px;
          font-weight: 700;
          font-family: 'Syne', sans-serif;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #9CA3AF;
          margin-bottom: 2px;
        }

        .qchip {
          font-size: 11px;
          font-family: 'DM Sans', sans-serif;
          padding: 5px 12px;
          border-radius: 999px;
          border: 1px solid #E5E7EB;
          background: #FFFFFF;
          color: #4B5563;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.34,1.56,0.64,1);
        }

        .qchip:hover {
          background: #EFF6FF;
          color: #1D4ED8;
          border-color: #BFDBFE;
          transform: translateY(-1px);
          box-shadow: 0 4px 10px rgba(148,163,184,0.3);
        }

        /* ── INPUT ── */
        .cw-input {
          padding: 8px 14px 10px;
          border-top: 1px solid #E5E7EB;
        }

        .ibox {
          display: flex;
          align-items: flex-end;
          gap: 10px;
          background: #FFFFFF;
          border: 1.5px solid #E5E7EB;
          border-radius: 14px;
          padding: 10px 10px 10px 16px;
          transition: all 0.25s;
        }

        .ibox:focus-within {
          border-color: #2563EB;
          background: #FFFFFF;
          box-shadow:
            0 0 0 3px rgba(37,99,235,0.15),
            0 8px 24px rgba(148,163,184,0.35);
        }

        .itxt {
          flex: 1;
          background: transparent;
          border: none; outline: none;
          font-size: 13px;
          font-family: 'DM Sans', sans-serif;
          color: #111827;
          resize: none;
          line-height: 1.5;
          max-height: 120px;
          min-height: 22px;
        }

        .itxt::placeholder { color: #9CA3AF; }

        .send-btn {
          width: 34px; height: 34px;
          border-radius: 10px;
          border: none;
          cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
          transition: all 0.25s cubic-bezier(0.34,1.56,0.64,1);
          background: linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%);
          box-shadow: 0 4px 14px rgba(37,99,235,0.35);
        }

        .send-btn:hover:not(:disabled) {
          transform: translateY(-1px) scale(1.03);
          box-shadow: 0 8px 20px rgba(37,99,235,0.45);
        }

        .send-btn:active:not(:disabled) { transform: translateY(0) scale(0.97); }

        .send-btn:disabled {
          background: #E5E7EB;
          box-shadow: none;
          cursor: not-allowed;
        }

        .ihint {
          font-size: 10px;
          color: #9CA3AF;
          text-align: center;
          margin-top: 6px;
          font-family: 'DM Mono', monospace;
        }

        /* Dark theme overrides */
        html[data-theme='dark'] .cw {
          background: #0B1020;
          color: #E5E7EB;
        }

        html[data-theme='dark'] .cw-msgs {
          scrollbar-color: rgba(156,163,175,0.45) transparent;
        }

        html[data-theme='dark'] .bubble.agent {
          background: rgba(17,24,39,0.55);
          border-color: rgba(255,255,255,0.12);
          color: #E5E7EB;
        }

        html[data-theme='dark'] .bubble.user-b {
          background: #2563EB;
          border-color: rgba(255,255,255,0.08);
        }

        html[data-theme='dark'] .typing-bub {
          background: rgba(17,24,39,0.55);
          border-color: rgba(255,255,255,0.12);
        }

        html[data-theme='dark'] .qchip {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.95);
        }

        html[data-theme='dark'] .qchip:hover {
          background: rgba(37,99,235,0.14);
          color: #BFDBFE;
          border-color: rgba(191,219,254,0.30);
        }

        html[data-theme='dark'] .ibox {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
        }

        html[data-theme='dark'] .ibox:focus-within {
          border-color: rgba(37,99,235,0.55);
          box-shadow:
            0 0 0 3px rgba(37,99,235,0.25),
            0 8px 24px rgba(0,0,0,0.35);
        }

        html[data-theme='dark'] .itxt { color: #E5E7EB; }
        html[data-theme='dark'] .itxt::placeholder { color: rgba(156,163,175,0.8); }
      `}</style>

      <div className="cw">
        <div className="cw-msgs">
          {messages.map((msg) => (
            <div key={msg.id} className={`mrow ${msg.role === 'user' ? 'user' : ''}`}>
              <div className={`av ${msg.role === 'user' ? 'user-av' : 'agent'}`}>
                {msg.role === 'user' ? 'A' : 'E'}
              </div>
              <div className="mbody">
                {msg.role === 'assistant' && msg.toolsUsed && msg.toolsUsed.length > 0 && (
                  <div className="tool-tags">
                    {[...new Set(msg.toolsUsed)].map(t => (
                      <span key={t} className="tool-tag">{TOOL_LABELS[t] ?? t}</span>
                    ))}
                  </div>
                )}
                <div className={`bubble ${msg.role === 'user' ? 'user-b' : 'agent'}`}>
                  {msg.role === 'assistant' ? (
                    <div className="md">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({ node, ...props }) => (
                            <a {...props} target="_blank" rel="noopener noreferrer" />
                          ),
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <span style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</span>
                  )}
                </div>
                <span className="mtime">
                  {msg.timestamp.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                </span>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="typing-row">
              <div className="av agent">E</div>
              <div className="typing-bub">
                <div className="typing-dots">
                  <div className="tdot" /><div className="tdot" /><div className="tdot" />
                </div>
                {loadingStep && <span className="tlabel">{loadingStep}</span>}
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {messages.length === 1 && (
          <div className="quick-area">
            <span className="quick-label">Try asking</span>
            {QUICK_PROMPTS.map(p => (
              <button key={p} className="qchip" onClick={() => sendMessage(p)}>{p}</button>
            ))}
          </div>
        )}

        <div className="cw-input">
          <div className="ibox">
            <textarea
              ref={inputRef}
              className="itxt"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Tell me what to do..."
              rows={1}
            />
            <button className="send-btn" onClick={() => sendMessage()} disabled={!input.trim() || isLoading}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
          <p className="ihint">↵ send · shift+↵ new line</p>
        </div>
      </div>

      {pendingEmail && (
        <ConfirmEmailModal email={pendingEmail} onConfirm={handleEmailConfirmed} onCancel={handleEmailCancelled} />
      )}
    </>
  );
}
