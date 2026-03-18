'use client';

import { useEffect, useMemo, useState } from 'react';

type CategoryKey = 'deadline_approaching' | 'respond_on_priority' | 'waiting_for_response';

type Email = {
  id: string;
  subject: string;
  bodyPreview: string;
  from: { name: string; email: string };
  receivedAt: string;
  isRead: boolean;
  conversationId: string;
  webLink?: string;
  importance: 'low' | 'normal' | 'high';
  categorisation: {
    category: CategoryKey;
    label: string;
    urgencyScore: number;
    summary: string;
    suggestedAction: string;
    senderContext: string;
    isSpamOrMarketing: boolean;
  };
};

type InboxPayload =
  | { success: true; counts: Record<CategoryKey, number>; buckets: Record<CategoryKey, Email[]> }
  | { error: string; detail?: string };

const ORDER: CategoryKey[] = ['deadline_approaching', 'respond_on_priority', 'waiting_for_response'];

const LABELS: Record<CategoryKey, string> = {
  deadline_approaching: 'Deadline Approaching',
  respond_on_priority: 'Respond On Priority',
  waiting_for_response: 'Waiting for Response',
};

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

export default function SmartInboxSidebarSection() {
  const [data, setData] = useState<InboxPayload | null>(null);
  const [loading, setLoading] = useState(false);
  // Local-only dismissal so "already replied / no action needed" items disappear from the UI.
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<Record<CategoryKey, boolean>>({
    deadline_approaching: true,
    respond_on_priority: false,
    waiting_for_response: false,
  });
  const [showMore, setShowMore] = useState<Record<CategoryKey, boolean>>({
    deadline_approaching: false,
    respond_on_priority: false,
    waiting_for_response: false,
  });

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/outlook/inbox');
      const json = (await res.json()) as InboxPayload;
      setData(json);
    } catch (e) {
      const message = e instanceof Error ? e.message : undefined;
      setData({ error: message ?? 'Failed to load' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // Refresh every 90s while page is open.
    const id = window.setInterval(load, 90_000);
    return () => window.clearInterval(id);
  }, []);

  const buckets = useMemo(() => {
    if (!data || 'error' in data) return null;
    return data.buckets;
  }, [data]);

  function sendToAgent(prompt: string) {
    window.dispatchEvent(new CustomEvent('ethinos:quickprompt', { detail: prompt }));
  }

  function dismissMessage(id: string) {
    setDismissedIds(prev => ({ ...prev, [id]: true }));
  }

  return (
    <>
      <style>{`
        .si-card {
          border: 1px solid rgba(99,102,241,0.18);
          border-radius: 12px;
          padding: 9px;
          background: rgba(255,255,255,0.78);
          backdrop-filter: blur(10px);
        }
        .si-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          user-select: none;
          border-radius: 10px;
        }
        .si-title {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .si-title span {
          font-size: 12px;
          font-weight: 700;
          color: #1A1A1A;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .si-pill {
          font-size: 11px;
          color: #4F46E5;
          font-family: 'DM Mono', monospace;
          border: 1px solid rgba(79,70,229,0.22);
          background: rgba(79,70,229,0.08);
          padding: 2px 8px;
          border-radius: 999px;
        }
        .si-chevron {
          font-size: 12px;
          color: #6B7280;
          transform: translateY(-1px) rotate(0deg);
          transition: transform 240ms ease, opacity 200ms ease;
        }
        .si-item {
          padding-top: 8px;
          margin-top: 8px;
          border-top: 1px solid rgba(148,163,184,0.22);
        }
        .si-subject {
          font-size: 12px;
          font-weight: 700;
          color: #1A1A1A;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .si-meta {
          font-size: 11px;
          color: #AAA;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .si-preview {
          font-size: 12px;
          color: #555;
          margin-top: 6px;
          line-height: 1.45;
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .si-suggest {
          font-size: 11px;
          color: #4B5563;
          margin-top: 6px;
          line-height: 1.4;
          padding: 7px 8px;
          border-radius: 10px;
          background: linear-gradient(180deg, rgba(37,99,235,0.08), rgba(255,255,255,0.65));
          border: 1px solid rgba(37,99,235,0.14);
        }
        .si-actions {
          display: flex;
          gap: 8px;
          margin-top: 8px;
          flex-wrap: wrap;
        }
        .si-btn-primary {
          font-size: 11px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid rgba(37,99,235,0.26);
          background: linear-gradient(135deg, rgba(37,99,235,0.18) 0%, rgba(168,85,247,0.14) 100%);
          color: #1D4ED8;
          cursor: pointer;
          font-weight: 700;
          transition: transform 160ms ease, box-shadow 160ms ease, filter 160ms ease;
        }
        .si-btn-primary:hover {
          transform: translateY(-1px);
          box-shadow: 0 10px 20px rgba(37,99,235,0.12);
          filter: saturate(1.05);
        }
        .si-btn-ghost {
          font-size: 11px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid #E5E7EB;
          background: rgba(255,255,255,0.75);
          color: #666;
          cursor: pointer;
          font-weight: 700;
          text-decoration: none;
          transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease, background 160ms ease;
        }
        .si-btn-ghost:hover {
          transform: translateY(-1px);
          border-color: rgba(37,99,235,0.25);
          box-shadow: 0 10px 20px rgba(148,163,184,0.16);
          background: rgba(255,255,255,0.92);
        }
        .si-more {
          width: 100%;
          text-align: center;
          margin-top: 8px;
          font-size: 11px;
          color: #AAA;
          cursor: pointer;
          background: transparent;
          border: none;
          text-decoration: underline;
          transition: color 160ms ease;
        }
        .si-more:hover { color: #7B8794; }

        /* Smooth expand/collapse for bucket sections */
        .si-collapse {
          overflow: hidden;
          transition:
            max-height 340ms cubic-bezier(0.34,1.56,0.64,1),
            opacity 240ms ease,
            transform 340ms cubic-bezier(0.34,1.56,0.64,1);
          will-change: max-height, opacity, transform;
        }

        @media (prefers-reduced-motion: reduce) {
          .si-collapse { transition: none; }
          html { scroll-behavior: auto; }
        }

        /* Dark theme overrides (vibrant + readable) */
        html[data-theme='dark'] .si-card {
          border-color: rgba(129,140,248,0.35);
          background: rgba(15,23,42,0.62);
        }

        html[data-theme='dark'] .si-title span { color: #F3F4F6; }
        html[data-theme='dark'] .si-subject { color: #F3F4F6; }
        html[data-theme='dark'] .si-meta { color: rgba(156,163,175,0.92); }

        html[data-theme='dark'] .si-suggest {
          background: linear-gradient(180deg, rgba(99,102,241,0.22), rgba(15,23,42,0.55));
          border-color: rgba(99,102,241,0.25);
        }

        html[data-theme='dark'] .si-preview { color: rgba(209,213,219,0.95); }

        html[data-theme='dark'] .si-pill {
          color: #C7D2FE;
          border-color: rgba(129,140,248,0.28);
          background: rgba(99,102,241,0.14);
        }

        html[data-theme='dark'] .si-btn-ghost {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.92);
        }

        html[data-theme='dark'] .si-btn-primary {
          color: #A5B4FC;
          border-color: rgba(129,140,248,0.40);
        }

        html[data-theme='dark'] .si-more { color: rgba(156,163,175,0.85); }
        html[data-theme='dark'] .si-chevron { color: rgba(156,163,175,0.85); }
      `}</style>

      <div className="section-label">
        <span>Smart Inbox</span>
        <button
          onClick={load}
          style={{
            fontSize: 11,
            border: 'none',
            background: 'transparent',
            color: 'inherit',
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          Refresh
        </button>
      </div>

      {loading && !data && <p style={{ fontSize: 12, color: '#CCC' }}>Loading…</p>}

      {data && 'error' in data && (
        <p style={{ fontSize: 12, color: '#CCC' }}>
          {data.error.toLowerCase().includes('not authenticated')
            ? 'Connect Outlook/Teams to see Smart Inbox.'
            : data.error}
        </p>
      )}

      {buckets && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {ORDER.map((k) => {
            const list = (buckets[k] ?? []).filter(m => !dismissedIds[m.id]);
            const limit = showMore[k] ? 10 : 3;
            const top = list.slice(0, limit);
            const isOpen = open[k];
            return (
              <div key={k} className="si-card">
                <div
                  className="si-head"
                  onClick={() => setOpen(prev => ({ ...prev, [k]: !prev[k] }))}
                  role="button"
                  aria-expanded={isOpen}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setOpen(prev => ({ ...prev, [k]: !prev[k] }));
                  }}
                >
                  <div className="si-title">
                    <span>{LABELS[k]}</span>
                    <span className="si-pill">{list.length}</span>
                  </div>
                  <span
                    className="si-chevron"
                    style={{ transform: isOpen ? 'translateY(-1px) rotate(0deg)' : 'translateY(-1px) rotate(-90deg)' }}
                    aria-hidden="true"
                  >
                    ▾
                  </span>
                </div>

                <div
                  className="si-collapse"
                  aria-hidden={!isOpen}
                  style={{
                    maxHeight: isOpen ? 900 : 0,
                    opacity: isOpen ? 1 : 0,
                    transform: isOpen ? 'translateY(0px)' : 'translateY(-6px)',
                    pointerEvents: isOpen ? 'auto' : 'none',
                  }}
                >
                  {top.length === 0 ? (
                    <div style={{ fontSize: 12, color: '#CCC', paddingTop: 10 }}>Nothing here.</div>
                  ) : (
                    <div>
                      {top.map((m) => (
                        <div key={m.id} className="si-item">
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                            <div style={{ minWidth: 0 }}>
                              <div className="si-subject">{m.subject || '(No subject)'}</div>
                              <div className="si-meta">
                                {m.from?.name || 'Unknown'} · {formatWhen(m.receivedAt)} · {m.isRead ? 'Read' : 'Unread'}
                              </div>
                            </div>
                            <div className="si-pill" title={m.categorisation.senderContext}>
                              {m.categorisation.urgencyScore}
                            </div>
                          </div>

                          <div className="si-preview">{m.bodyPreview || ''}</div>
                          <div className="si-suggest">
                            <strong>Suggested</strong>: {m.categorisation.suggestedAction}
                          </div>

                          <div className="si-actions">
                            <button
                              className="si-btn-primary"
                              onClick={() =>
                                sendToAgent(
                                  `Reply Now: Before drafting, ask me what I want to reply (key points).\n` +
                                    `MessageId: ${m.id}\n` +
                                    `ConversationId: ${m.conversationId}\n` +
                                    `From: ${m.from?.name} <${m.from?.email}>\n` +
                                    `Subject: ${m.subject}\n` +
                                    `My intent: Please draft once I answer.\n` +
                                    `PreviousEmailPreview: ${m.bodyPreview}\n` +
                                    `Instruction: `
                                )
                              }
                            >
                              Reply Now
                            </button>

                            {k !== 'deadline_approaching' && (
                              <button
                                className="si-btn-ghost"
                                onClick={() =>
                                  sendToAgent(
                                    `Send a follow-up email via Outlook to ${m.from?.name} (${m.from?.email}).\n` +
                                      `Goal: Request an update/response from them about this Outlook email thread.\n` +
                                      `Ask: "Could you please confirm/update when you can deliver/act on this?"\n` +
                                      `Keep it short (2-4 sentences), polite, and action-oriented.\n\n` +
                                      `If the recipient email is missing/blank, resolve their email via resolve_contact using their name (${m.from?.name}) first.\n` +
                                      `Thread context: ConversationId: ${m.conversationId}\n` +
                                      `RelatedEmailMessageId: ${m.id}\n` +
                                      `Original Subject: ${m.subject}\n` +
                                      `PreviousEmailPreview: ${m.bodyPreview}\n\n` +
                                      `Draft requirements:\n` +
                                      `- First, call outlook_read_thread using the conversationId to understand context.\n` +
                                      `- Then draft the reply using the exact email draft format: \n` +
                                      `---\nTo: ...\nSubject: ...\n\nBody...\n---\n` +
                                      `- End by asking: "Shall I send this, edit it, or schedule a follow-up?"\n` +
                                      `Instruction: `
                                  )
                                }
                              >
                                Send a follow up
                              </button>
                            )}

                            {k === 'waiting_for_response' && (
                              <button
                                className="si-btn-ghost"
                                onClick={() => dismissMessage(m.id)}
                                title="No reply needed for this item"
                              >
                                No Reply
                              </button>
                            )}

                            {m.webLink && (
                              <a className="si-btn-ghost" href={m.webLink} target="_blank" rel="noopener noreferrer">
                                Open
                              </a>
                            )}
                          </div>
                        </div>
                      ))}

                      {list.length > limit && (
                        <button
                          className="si-more"
                          onClick={() => setShowMore(prev => ({ ...prev, [k]: !prev[k] }))}
                        >
                          {showMore[k] ? 'Show less' : 'Show more'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

