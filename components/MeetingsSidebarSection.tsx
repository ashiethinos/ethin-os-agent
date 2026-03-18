'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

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

function formatIstDateInputValue(d: Date) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    // Fallback: local date, still works for relative shifting.
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
}

function parseIstDateInputValue(dateStr: string) {
  // Interpret date input as IST date at midnight.
  return new Date(`${dateStr}T00:00:00+05:30`);
}

export default function MeetingsSidebarSection() {
  const [data, setData] = useState<ApiResp | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [selectedDate, setSelectedDate] = useState(() => formatIstDateInputValue(new Date()));

  const dayLabel = useMemo(() => {
    const d = parseIstDateInputValue(selectedDate);
    if (Number.isNaN(d.getTime())) return 'Selected day';
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  }, [selectedDate]);

  const load = useCallback(async (dateValue: string) => {
    setLoading(true);
    try {
      const qs = `?date=${encodeURIComponent(dateValue)}`;
      const res = await fetch(`/api/outlook/calendar${qs}`);
      const json = (await res.json()) as ApiResp;
      setData(json);
    } catch (e) {
      const message = e instanceof Error ? e.message : undefined;
      setData({ error: message ?? 'Failed to load meetings' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setShowDetail(false);
    load(selectedDate);
    const id = window.setInterval(() => load(selectedDate), 120_000);
    return () => window.clearInterval(id);
  }, [selectedDate]);

  const tz = useMemo(() => {
    if (!data || 'error' in data) return 'Asia/Kolkata';
    return data.timeZone || 'Asia/Kolkata';
  }, [data]);

  return (
    <>
      <style>{`
        .ms-topbar {
          display: flex;
          justify-content: space-between;
          margin-bottom: 6px;
          gap: 8px;
          align-items: center;
          flex-wrap: wrap;
        }

        .ms-date-controls {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .ms-btn {
          font-size: 10px;
          padding: 5px 9px;
          border-radius: 9px;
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

        .ms-date-input {
          font-size: 10px;
          padding: 5px 8px;
          border-radius: 9px;
          border: 1px solid #E5E7EB;
          background: rgba(255,255,255,0.9);
          color: #374151;
          font-family: 'DM Sans', sans-serif;
          cursor: pointer;
        }

        .ms-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .ms-item {
          border: 1px solid rgba(231,229,228,0.9);
          background: rgba(255,255,255,0.85);
          border-radius: 12px;
          padding: 8px;
        }

        .ms-top {
          display: flex;
          gap: 8px;
          align-items: flex-start;
        }

        .ms-time {
          width: 58px;
          flex-shrink: 0;
          font-family: 'DM Mono', monospace;
          font-size: 9px;
          color: #6B7280;
          line-height: 1.35;
          padding-top: 0px;
        }

        .ms-title {
          font-size: 11px;
          font-weight: 800;
          color: #111827;
          line-height: 1.35;
          min-width: 0;
          flex: 1;
        }

        .ms-meta {
          font-size: 10px;
          color: #9CA3AF;
          margin-top: 3px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .ms-actions {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
          margin-top: 6px;
        }

        .ms-link {
          font-size: 10px;
          padding: 5px 9px;
          border-radius: 9px;
          border: 1px solid #E5E7EB;
          background: rgba(255,255,255,0.9);
          color: #374151;
          text-decoration: none;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .ms-link.primary {
          border-color: #BBF7D0;
          background: #F0FDF4;
          color: #166534;
        }

        .ms-muted {
          font-size: 11px;
          color: #9CA3AF;
          line-height: 1.4;
        }

        .ms-detail {
          font-size: 10px;
          color: #6B7280;
          background: rgba(17,24,39,0.04);
          border: 1px solid rgba(17,24,39,0.08);
          border-radius: 12px;
          padding: 8px;
          margin-top: 8px;
          white-space: pre-wrap;
          word-break: break-word;
          font-family: 'DM Mono', monospace;
        }

        .ms-collapse {
          overflow: hidden;
          transition:
            max-height 340ms cubic-bezier(0.34,1.56,0.64,1),
            opacity 240ms ease,
            transform 340ms cubic-bezier(0.34,1.56,0.64,1);
          will-change: max-height, opacity, transform;
        }

        @media (prefers-reduced-motion: reduce) {
          .ms-collapse { transition: none; }
        }

        /* Dark theme overrides (vibrant + readable) */
        html[data-theme='dark'] .ms-topbar { color: rgba(229,231,235,0.92); }

        html[data-theme='dark'] .ms-btn {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.95);
        }

        html[data-theme='dark'] .ms-list { gap: 8px; }

        html[data-theme='dark'] .ms-item {
          background: rgba(17,24,39,0.55);
          border-color: rgba(148,163,184,0.18);
        }

        html[data-theme='dark'] .ms-time { color: rgba(156,163,175,0.9); }
        html[data-theme='dark'] .ms-title { color: #F9FAFB; }
        html[data-theme='dark'] .ms-meta { color: rgba(156,163,175,0.92); }

        html[data-theme='dark'] .ms-link {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.95);
        }

        html[data-theme='dark'] .ms-link.primary {
          background: rgba(16,185,129,0.18);
          border-color: rgba(52,211,153,0.30);
          color: #34D399;
        }

        html[data-theme='dark'] .ms-muted { color: rgba(156,163,175,0.92); }

        html[data-theme='dark'] .ms-detail {
          background: rgba(0,0,0,0.12);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.92);
        }

        html[data-theme='dark'] .ms-date-input {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.95);
        }
      `}</style>

      <div className="ms-topbar">
        <div className="ms-date-controls">
          <button
            className="ms-btn"
            onClick={() => {
              const base = parseIstDateInputValue(selectedDate);
              if (Number.isNaN(base.getTime())) return;
              const next = new Date(base.getTime() - 24 * 60 * 60 * 1000);
              setSelectedDate(formatIstDateInputValue(next));
            }}
            disabled={loading}
            type="button"
            aria-label="Previous day"
          >
            Prev
          </button>

          <input
            className="ms-date-input"
            type="date"
            value={selectedDate}
            onChange={(e) => {
              const next = e.target.value;
              if (!next) return;
              setSelectedDate(next);
            }}
            aria-label="Select date"
          />

          <button
            className="ms-btn"
            onClick={() => {
              const base = parseIstDateInputValue(selectedDate);
              if (Number.isNaN(base.getTime())) return;
              const next = new Date(base.getTime() + 24 * 60 * 60 * 1000);
              setSelectedDate(formatIstDateInputValue(next));
            }}
            disabled={loading}
            type="button"
            aria-label="Next day"
          >
            Next
          </button>
        </div>

        <button className="ms-btn" onClick={() => load(selectedDate)} disabled={loading} type="button">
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
            <div style={{ marginTop: 6 }}>
              <button className="ms-btn" onClick={() => setShowDetail(v => !v)}>
                {showDetail ? 'Hide details' : 'Show details'}
              </button>
              <div
                className="ms-collapse"
                aria-hidden={!showDetail}
                style={{
                  maxHeight: showDetail ? 240 : 0,
                  opacity: showDetail ? 1 : 0,
                  transform: showDetail ? 'translateY(0px)' : 'translateY(-6px)',
                  pointerEvents: showDetail ? 'auto' : 'none',
                }}
              >
                <div className="ms-detail">{data.detail}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {data && !('error' in data) && (
        <div className="ms-list">
          {data.events.length === 0 ? (
            <p className="ms-muted">No meetings on {dayLabel}.</p>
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

