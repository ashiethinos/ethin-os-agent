import { getSession } from '@/lib/session';
import { getUpcomingEvents } from '@/lib/calendar';
import { getAuthenticatedClient } from '@/lib/gmail';
import ChatWindow from '@/components/ChatWindow';
import NewsSidebarSection from '@/components/NewsSidebarSection';
import Link from 'next/link';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth_success?: string; auth_error?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  const isConnected = Boolean(session.tokens?.access_token);

  let events: any[] = [];
  if (isConnected && session.tokens) {
    try {
      const auth = getAuthenticatedClient(session.tokens);
      const result = await getUpcomingEvents(auth, 3);
      events = result.events ?? [];
    } catch {}
  }

  const now = new Date();

  const today = now.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Kolkata',
  });

  const hourInIst = parseInt(
    new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    }).format(now),
    10
  );

  const greeting =
    hourInIst < 5
      ? 'Good evening'
      : hourInIst < 12
      ? 'Good morning'
      : hourInIst < 17
      ? 'Good afternoon'
      : 'Good evening';

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        body {
          font-family: 'DM Sans', sans-serif;
          background: #F7F6F3;
          color: #1A1A1A;
          min-height: 100vh;
        }

        .app-shell {
          display: grid;
          grid-template-rows: 56px 1fr;
          height: 100vh;
          overflow: hidden;
        }

        /* ── NAV ── */
        .nav {
          background: #000;
          border-bottom: 1px solid #E8E6E1;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 24px;
          position: relative;
          z-index: 10;
        }

        .nav-left { display: flex; align-items: center; gap: 10px; }

        .nav-logo {
          height: 28px;
          width: auto;
          object-fit: contain;
        }

        .nav-divider {
          width: 1px;
          height: 18px;
          background: #E8E6E1;
        }

        .nav-label {
          font-size: 17px;
          font-weight: 500;
          color: #fff;
          letter-spacing: 0.04em;
  
         
        }

        .nav-label-os {
          font-size: 19px;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
          background: linear-gradient(90deg, #34D399, #22C55E);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          margin-left: 2px;
        }

        .nav-right { display: flex; align-items: center; gap: 12px; }

        .status-dot {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: #888;
        }

        .dot-green {
          width: 6px; height: 6px;
          border-radius: 50%;
          background: #22C55E;
          box-shadow: 0 0 0 2px rgba(34,197,94,0.2);
        }

        .dot-gray {
          width: 6px; height: 6px;
          border-radius: 50%;
          background: #CBD5E1;
        }

        .btn-connect {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          font-weight: 500;
          padding: 6px 14px;
          border-radius: 6px;
          background: #1A1A1A;
          color: #fff;
          text-decoration: none;
          transition: opacity 0.15s;
          font-family: 'DM Sans', sans-serif;
        }

        .btn-connect:hover { opacity: 0.85; }

        .btn-disconnect {
          font-size: 11px;
          color: #AAA;
          background: none;
          border: none;
          cursor: pointer;
          font-family: 'DM Sans', sans-serif;
          text-decoration: underline;
        }

        .btn-disconnect:hover { color: #666; }

        /* ── MAIN LAYOUT ── */
        .main-layout {
          display: grid;
          grid-template-columns: 1fr 340px;
          gap: 0;
          height: 100%;
          overflow: hidden;
        }

        /* ── CHAT AREA ── */
        .chat-area {
          display: flex;
          flex-direction: column;
          background: #F7F6F3;
          padding: 24px;
          gap: 16px;
          overflow: hidden;
        }

        .chat-header {
          flex-shrink: 0;
        }

        .greeting {
          font-size: 11px;
          font-weight: 500;
          color: #AAA;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          margin-bottom: 2px;
        }

        .chat-title {
          font-size: 20px;
          font-weight: 600;
          color: #1A1A1A;
          letter-spacing: -0.02em;
        }

        .chat-title span {
          color: #888;
          font-weight: 300;
        }

        .chat-window-wrap {
          flex: 1;
          min-height: 0;
          background: #FFFFFF;
          border-radius: 12px;
          border: 1px solid #E8E6E1;
          overflow: hidden;
        }

        /* ── SIDEBAR ── */
        .sidebar {
          border-left: 1px solid #E8E6E1;
          background: #FFFFFF;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }

        .sidebar-section {
          padding: 20px;
          border-bottom: 1px solid #F0EEE9;
        }

        .sidebar-section:last-child {
          border-bottom: none;
          flex: 1;
          overflow-y: auto;
        }

        .section-label {
          font-size: 10px;
          font-weight: 600;
          color: #AAA;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          margin-bottom: 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        /* ── AGENDA ── */
        .date-chip {
          font-size: 12px;
          font-weight: 500;
          color: #1A1A1A;
          background: #F7F6F3;
          border: 1px solid #E8E6E1;
          padding: 5px 10px;
          border-radius: 20px;
          margin-bottom: 14px;
          display: inline-block;
        }

        .event-item {
          display: flex;
          gap: 10px;
          padding: 8px 0;
          border-bottom: 1px solid #F7F6F3;
        }

        .event-item:last-child { border-bottom: none; }

        .event-time-col {
          width: 48px;
          flex-shrink: 0;
        }

        .event-time {
          font-size: 10px;
          font-family: 'DM Mono', monospace;
          color: #AAA;
          line-height: 1.4;
        }

        .event-dot {
          width: 6px; height: 6px;
          border-radius: 50%;
          background: #1A1A1A;
          margin-top: 5px;
          flex-shrink: 0;
        }

        .event-info { flex: 1; min-width: 0; }

        .event-title {
          font-size: 12px;
          font-weight: 500;
          color: #1A1A1A;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .event-date {
          font-size: 11px;
          color: #AAA;
          margin-top: 1px;
        }

        .event-meet {
          font-size: 10px;
          color: #4285F4;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          gap: 3px;
          margin-top: 2px;
        }

        .no-events {
          font-size: 12px;
          color: #CCC;
          text-align: center;
          padding: 16px 0;
        }

        .connect-prompt {
          text-align: center;
          padding: 12px 0;
        }

        .connect-prompt p {
          font-size: 12px;
          color: #CCC;
          margin-bottom: 10px;
        }

        /* ── NEWS SECTION ── */
        .news-scroll {
          flex: 1;
          overflow-y: auto;
        }

        /* ── BANNER ── */
        .banner {
          padding: 8px 24px;
          font-size: 12px;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .banner-success {
          background: #F0FDF4;
          color: #166534;
          border-bottom: 1px solid #BBF7D0;
        }

        .banner-error {
          background: #FEF2F2;
          color: #991B1B;
          border-bottom: 1px solid #FECACA;
        }
      `}</style>

      <div className="app-shell">

        {/* NAV */}
        <nav className="nav">
          <div className="nav-left">
            <span className="nav-label">
              ethin<span className="nav-label-os">OS</span>
            </span>
            <div className="nav-divider" />
            <span className="nav-label">AI Chief of Staff</span>
          </div>

          <div className="nav-right">
            {isConnected ? (
              <>
                <div className="status-dot">
                  <span className="dot-green" />
                  <span>{session.userEmail ?? 'Gmail connected'}</span>
                </div>
                <form action="/api/auth/google" method="POST" style={{ display: 'inline' }}>
                  <button type="submit" className="btn-disconnect">Disconnect</button>
                </form>
              </>
            ) : (
              <Link href="/api/auth/google" className="btn-connect">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                Connect Gmail
              </Link>
            )}
          </div>
        </nav>

        {/* Banners */}
        {sp.auth_success && (
          <div className="banner banner-success">
            ✓ Gmail connected — EthinOS can now send emails and read your calendar.
          </div>
        )}
        {sp.auth_error && (
          <div className="banner banner-error">
            ✗ {sp.auth_error}
          </div>
        )}

        {/* BODY */}
        <div className="main-layout">

          {/* CHAT */}
          <div className="chat-area">
            <div className="chat-header">
              <p className="greeting">{greeting}, Ashi</p>
              <h1 className="chat-title">What can I do for you <span>today?</span></h1>
            </div>
            <div className="chat-window-wrap">
              <ChatWindow />
            </div>
          </div>

          {/* SIDEBAR */}
          <aside className="sidebar">

            {/* AGENDA */}
            <div className="sidebar-section">
              <div className="section-label">
                <span>Upcoming</span>
                <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, fontSize: '11px', color: '#CCC' }}>
                  Next 3 days
                </span>
              </div>

              {!isConnected ? (
                <div className="connect-prompt">
                  <p>Connect Gmail to see your calendar</p>
                  <Link href="/api/auth/google" className="btn-connect" style={{ display: 'inline-flex', fontSize: '11px' }}>
                    Connect Gmail
                  </Link>
                </div>
              ) : events.length === 0 ? (
                <p className="no-events">No upcoming events</p>
              ) : (
                <div>
                  <div className="date-chip">{today}</div>
                  {events.map((e) => (
                    <div key={e.id} className="event-item">
                      <div className="event-time-col">
                        <div className="event-time">
                          {e.isAllDay ? 'All day' : e.time.split('–')[0].trim()}
                        </div>
                      </div>
                      <div className="event-dot" />
                      <div className="event-info">
                        <div className="event-title">{e.title}</div>
                        <div className="event-date">{e.date}</div>
                        {e.meetLink && (
                          <a href={e.meetLink} target="_blank" rel="noopener noreferrer" className="event-meet">
                            ↗ Join Meet
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* NEWS */}
            <div
              className="sidebar-section news-scroll"
              style={{ flex: 1, overflowY: 'auto' }}
            >
              <NewsSidebarSection />
            </div>

          </aside>
        </div>
      </div>
    </>
  );
}
