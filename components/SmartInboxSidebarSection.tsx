'use client';

import { useEffect, useMemo, useState } from 'react';

type CategoryKey = 'respond_fast' | 'timeline_approaching' | 'important' | 'low_priority';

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
  };
};

type InboxPayload =
  | { success: true; counts: Record<CategoryKey, number>; buckets: Record<CategoryKey, Email[]> }
  | { error: string; detail?: string };

const ORDER: CategoryKey[] = ['respond_fast', 'timeline_approaching', 'important', 'low_priority'];

const LABELS: Record<CategoryKey, string> = {
  respond_fast: '🔴 Respond Fast',
  timeline_approaching: '⏳ Timeline Approaching',
  important: '📌 Important',
  low_priority: '💤 Low Priority',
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
  const [open, setOpen] = useState<Record<CategoryKey, boolean>>({
    respond_fast: true,
    timeline_approaching: true,
    important: false,
    low_priority: false,
  });
  const [showMore, setShowMore] = useState<Record<CategoryKey, boolean>>({
    respond_fast: false,
    timeline_approaching: false,
    important: false,
    low_priority: false,
  });

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/outlook/inbox');
      const json = (await res.json()) as InboxPayload;
      setData(json);
    } catch (e: any) {
      setData({ error: e?.message ?? 'Failed to load' });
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

  return (
    <>
      <style>{`
        .si-card {
          border: 1px solid #F0EEE9;
          border-radius: 12px;
          padding: 10px;
          background: #FFF;
        }
        .si-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          user-select: none;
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
          color: #AAA;
          font-family: 'DM Mono', monospace;
        }
        .si-chevron {
          font-size: 12px;
          color: #AAA;
          transform: translateY(-1px);
        }
        .si-item {
          padding-top: 10px;
          margin-top: 10px;
          border-top: 1px solid #F7F6F3;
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
          color: #6B7280;
          margin-top: 6px;
          line-height: 1.4;
          padding: 7px 8px;
          border-radius: 10px;
          background: #F9FAFB;
          border: 1px solid #EEF2F7;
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
          border: 1px solid #BFDBFE;
          background: #EFF6FF;
          color: #1D4ED8;
          cursor: pointer;
          font-weight: 700;
        }
        .si-btn-ghost {
          font-size: 11px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid #E5E7EB;
          background: #FFF;
          color: #666;
          cursor: pointer;
          font-weight: 700;
          text-decoration: none;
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
        }
      `}</style>

      <div className="section-label">
        <span>Smart Inbox</span>
        <button
          onClick={load}
          style={{
            fontSize: 11,
            border: 'none',
            background: 'transparent',
            color: '#AAA',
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {ORDER.map((k) => {
            const list = buckets[k] ?? [];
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
                  <span className="si-chevron">{isOpen ? '▾' : '▸'}</span>
                </div>

                {isOpen && (
                  <>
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
                                    `Reply Now: Draft a reply to this Outlook email.\n` +
                                      `MessageId: ${m.id}\n` +
                                      `ConversationId: ${m.conversationId}\n` +
                                      `From: ${m.from?.name} <${m.from?.email}>\n` +
                                      `Subject: ${m.subject}\n` +
                                      `Instruction: `
                                  )
                                }
                              >
                                Reply Now
                              </button>

                              <button
                                className="si-btn-ghost"
                                onClick={() =>
                                  sendToAgent(
                                    `Delegate via Teams: Please message ${m.from?.name} (${m.from?.email}) with a clear next step.\n` +
                                      `RelatedEmailMessageId: ${m.id}\n` +
                                      `Subject: ${m.subject}\n` +
                                      `Instruction: `
                                  )
                                }
                              >
                                Delegate
                              </button>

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
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

