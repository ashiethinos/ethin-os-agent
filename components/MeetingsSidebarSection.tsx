'use client';

import { useEffect, useMemo, useState } from 'react';

type ApiResp =
  | {
      success: true;
      timeZone: string;
      range: { start: string; end: string };
      events: Array<{
        id: string;
        subject: string;
        start: { dateTime: string; timeZone?: string };
        end: { dateTime: string; timeZone?: string };
        location?: string;
        isOnlineMeeting?: boolean;
        joinUrl?: string;
        webLink?: string;
        organizer?: { name?: string; email?: string };
      }>;
    }
  | { error: string; detail?: string };

function formatTime(iso: string, timeZone: string) {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone });
  } catch {
    return '';
  }
}

export default function MeetingsSidebarSection() {
  const [data, setData] = useState<ApiResp | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDetail, setShowDetail] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/outlook/calendar/today');
      const json = (await res.json()) as ApiResp;
      setData(json);
    } catch (e: any) {
      setData({ error: e?.message ?? 'Failed to load meetings' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const id = window.setInterval(load, 120_000);
    return () => window.clearInterval(id);
  }, []);

  const tz = useMemo(() => {
    if (!data || 'error' in data) return 'Asia/Kolkata';
    return data.timeZone || 'Asia/Kolkata';
  }, [data]);

  return (
    <>
      <style>{`
        .ms-topbar {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 8px;
        }

        .ms-btn {
          font-size: 11px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid #E5E7EB;
          background: rgba(255,255,255,0.9);
          color: #374151;
          cursor: pointer;
          font-weight: 800;
        }

        .ms-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .ms-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .ms-item {
          border: 1px solid rgba(231,229,228,0.9);
          background: rgba(255,255,255,0.85);
          border-radius: 12px;
          padding: 10px;
        }

        .ms-top {
          display: flex;
          gap: 10px;
          align-items: flex-start;
        }

        .ms-time {
          width: 64px;
          flex-shrink: 0;
          font-family: 'DM Mono', monospace;
          font-size: 10px;
          color: #6B7280;
          line-height: 1.35;
          padding-top: 1px;
        }

        .ms-title {
          font-size: 12px;
          font-weight: 800;
          color: #111827;
          line-height: 1.35;
          min-width: 0;
          flex: 1;
        }

        .ms-meta {
          font-size: 11px;
          color: #9CA3AF;
          margin-top: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .ms-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          margin-top: 8px;
        }

        .ms-link {
          font-size: 11px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid #E5E7EB;
          background: rgba(255,255,255,0.9);
          color: #374151;
          text-decoration: none;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .ms-link.primary {
          border-color: #BBF7D0;
          background: #F0FDF4;
          color: #166534;
        }

        .ms-muted {
          font-size: 12px;
          color: #9CA3AF;
          line-height: 1.45;
        }

        .ms-detail {
          font-size: 11px;
          color: #6B7280;
          background: rgba(17,24,39,0.04);
          border: 1px solid rgba(17,24,39,0.08);
          border-radius: 12px;
          padding: 10px;
          margin-top: 10px;
          white-space: pre-wrap;
          word-break: break-word;
          font-family: 'DM Mono', monospace;
        }
      `}</style>

      <div className="ms-topbar">
        <button className="ms-btn" onClick={load} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {loading && !data && <p className="ms-muted">Loading…</p>}

      {data && 'error' in data && (
        <div>
          <p className="ms-muted">
            {data.error.toLowerCase().includes('not authenticated')
              ? 'Connect Outlook/Teams to see your meetings.'
              : data.error}
          </p>
          {data.detail && (
            <div style={{ marginTop: 8 }}>
              <button className="ms-btn" onClick={() => setShowDetail(v => !v)}>
                {showDetail ? 'Hide details' : 'Show details'}
              </button>
              {showDetail && <div className="ms-detail">{data.detail}</div>}
            </div>
          )}
        </div>
      )}

      {data && !('error' in data) && (
        <div className="ms-list">
          {data.events.length === 0 ? (
            <p className="ms-muted">No meetings today.</p>
          ) : (
            data.events.slice(0, 6).map((e) => {
              const start = formatTime(e.start.dateTime, tz);
              const end = formatTime(e.end.dateTime, tz);
              const where = e.location?.trim();
              const org = e.organizer?.name ?? (e.organizer?.email ? e.organizer.email.split('@')[0] : undefined);
              return (
                <div key={e.id} className="ms-item">
                  <div className="ms-top">
                    <div className="ms-time">
                      {start}
                      {end ? `\n– ${end}` : ''}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="ms-title" title={e.subject}>
                        {e.subject || '(No title)'}
                      </div>
                      <div className="ms-meta">
                        {org ? `Organizer: ${org}` : 'Organizer: —'}
                        {where ? ` · ${where}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="ms-actions">
                    {e.joinUrl && (
                      <a className="ms-link primary" href={e.joinUrl} target="_blank" rel="noopener noreferrer">
                        Join
                      </a>
                    )}
                    {e.webLink && (
                      <a className="ms-link" href={e.webLink} target="_blank" rel="noopener noreferrer">
                        Open
                      </a>
                    )}
                    {!e.joinUrl && !e.webLink && (
                      <span className="ms-muted">No link available.</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </>
  );
}

