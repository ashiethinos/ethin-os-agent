import { getSession } from '@/lib/session';
import ChatWindow from '@/components/ChatWindow';
import NewsSidebarSection from '@/components/NewsSidebarSection';
import SmartInboxSidebarSection from '@/components/SmartInboxSidebarSection';
import TasksSidebarSection from '@/components/TasksSidebarSection';
import QuickPromptButton from '@/components/QuickPromptButton';
import MeetingsSidebarSection from '@/components/MeetingsSidebarSection';
import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth_success?: string; auth_error?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  const isMicrosoftConnected = Boolean(session.tokens?.accessToken || session.tokens?.msRefreshToken);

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
          background: radial-gradient(1200px 600px at 15% 10%, rgba(37,99,235,0.12), transparent 60%),
                      radial-gradient(900px 500px at 80% 0%, rgba(16,185,129,0.10), transparent 55%),
                      #F7F6F3;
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
          grid-template-columns: 1fr 430px;
          gap: 0;
          height: 100%;
          overflow: hidden;
        }

        /* ── CHAT AREA ── */
        .chat-area {
          display: flex;
          flex-direction: column;
          background: transparent;
          padding: 20px;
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
          box-shadow: 0 18px 50px rgba(17,24,39,0.08);
        }

        /* ── SIDEBAR ── */
        .sidebar {
          border-left: 1px solid #E8E6E1;
          background:
            radial-gradient(700px 320px at 10% 0%, rgba(37,99,235,0.14), transparent 60%),
            radial-gradient(600px 280px at 90% 10%, rgba(168,85,247,0.12), transparent 55%),
            rgba(255,255,255,0.72);
          backdrop-filter: blur(16px);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }

        .sidebar-scroll {
          flex: 1;
          overflow-y: auto;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          scroll-behavior: smooth;
          scrollbar-gutter: stable;
        }

        .sidebar-card {
          border: 1px solid rgba(231,229,228,0.9);
          background: rgba(255,255,255,0.9);
          border-radius: 14px;
          padding: 12px;
          box-shadow: 0 10px 30px rgba(17,24,39,0.07);
        }

        .sidebar-card.accent-inbox {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(37,99,235,0.20), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(168,85,247,0.14), transparent 60%),
            rgba(255,255,255,0.9);
        }

        .sidebar-card.accent-tasks {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(245,158,11,0.18), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(37,99,235,0.12), transparent 60%),
            rgba(255,255,255,0.9);
        }

        .sidebar-card.accent-meet {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(16,185,129,0.18), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(59,130,246,0.12), transparent 60%),
            rgba(255,255,255,0.9);
        }

        .sidebar-card.accent-insight {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(168,85,247,0.18), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(16,185,129,0.10), transparent 60%),
            rgba(255,255,255,0.9);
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

        .mini-btn {
          font-size: 11px;
          border: 1px solid #E5E7EB;
          background: rgba(255,255,255,0.9);
          color: #374151;
          cursor: pointer;
          padding: 6px 10px;
          border-radius: 10px;
          font-weight: 700;
          transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
        }

        .mini-btn:hover {
          transform: translateY(-1px);
          border-color: #BFDBFE;
          box-shadow: 0 10px 20px rgba(37,99,235,0.12);
        }

        .mini-muted {
          font-size: 12px;
          color: #9CA3AF;
          line-height: 1.45;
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

        /* Dark theme (vibrant + readable) */
        html[data-theme='dark'] body {
          background:
            radial-gradient(1200px 600px at 15% 10%, rgba(99,102,241,0.20), transparent 60%),
            radial-gradient(900px 500px at 80% 0%, rgba(16,185,129,0.16), transparent 55%),
            #050814;
          color: #E5E7EB;
        }

        html[data-theme='dark'] .nav {
          background: #050507;
          border-bottom: 1px solid rgba(255,255,255,0.10);
        }

        html[data-theme='dark'] .nav-label { color: rgba(255,255,255,0.92); }
        html[data-theme='dark'] .btn-connect { background: #0B1220; }
        html[data-theme='dark'] .btn-disconnect { color: rgba(255,255,255,0.72); }
        html[data-theme='dark'] .btn-disconnect:hover { color: rgba(255,255,255,0.92); }

        html[data-theme='dark'] .chat-window-wrap {
          background: rgba(17,24,39,0.55);
          border-color: rgba(255,255,255,0.10);
          box-shadow: 0 18px 50px rgba(0,0,0,0.30);
        }

        html[data-theme='dark'] .greeting { color: rgba(156,163,175,0.95); }
        html[data-theme='dark'] .chat-title { color: #E5E7EB; }
        html[data-theme='dark'] .chat-title span { color: rgba(156,163,175,0.75); }

        html[data-theme='dark'] .status-dot { color: rgba(156,163,175,0.95); }
        html[data-theme='dark'] .dot-gray { background: rgba(148,163,184,0.35); }

        html[data-theme='dark'] .sidebar {
          border-left-color: rgba(255,255,255,0.10);
          background:
            radial-gradient(700px 320px at 10% 0%, rgba(99,102,241,0.22), transparent 60%),
            radial-gradient(600px 280px at 90% 10%, rgba(168,85,247,0.16), transparent 55%),
            rgba(3,7,18,0.65);
        }

        html[data-theme='dark'] .sidebar-card {
          background: rgba(17,24,39,0.55);
          border-color: rgba(255,255,255,0.10);
          box-shadow: 0 10px 30px rgba(0,0,0,0.28);
        }

        html[data-theme='dark'] .sidebar-card.accent-inbox {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(37,99,235,0.26), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(168,85,247,0.18), transparent 60%),
            rgba(17,24,39,0.55);
        }
        html[data-theme='dark'] .sidebar-card.accent-tasks {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(245,158,11,0.22), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(37,99,235,0.18), transparent 60%),
            rgba(17,24,39,0.55);
        }
        html[data-theme='dark'] .sidebar-card.accent-meet {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(16,185,129,0.24), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(59,130,246,0.16), transparent 60%),
            rgba(17,24,39,0.55);
        }
        html[data-theme='dark'] .sidebar-card.accent-insight {
          background:
            radial-gradient(600px 240px at 15% 0%, rgba(168,85,247,0.22), transparent 60%),
            radial-gradient(500px 220px at 92% 10%, rgba(16,185,129,0.12), transparent 60%),
            rgba(17,24,39,0.55);
        }

        html[data-theme='dark'] .section-label { color: rgba(156,163,175,0.95); }
        html[data-theme='dark'] .mini-btn {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.95);
        }
        html[data-theme='dark'] .mini-muted { color: rgba(156,163,175,0.9); }

        html[data-theme='dark'] .banner-success {
          background: rgba(16,185,129,0.16);
          color: #6EE7B7;
          border-bottom-color: rgba(110,231,183,0.22);
        }
        html[data-theme='dark'] .banner-error {
          background: rgba(239,68,68,0.14);
          color: #FCA5A5;
          border-bottom-color: rgba(252,165,165,0.22);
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
            <ThemeToggle />
            {isMicrosoftConnected ? (
              <>
                <div className="status-dot">
                  <span className="dot-green" />
                  <span>
                    {session.userEmail ??
                      'Microsoft connected'}
                  </span>
                </div>
                {isMicrosoftConnected && (
                  <form action="/api/auth/microsoft" method="POST" style={{ display: 'inline' }}>
                    <button type="submit" className="btn-disconnect">Disconnect Microsoft</button>
                  </form>
                )}
              </>
            ) : (
              <>
                <Link href="/api/auth/microsoft" className="btn-connect">
                  Connect Outlook / Teams
                </Link>
              </>
            )}
          </div>
        </nav>

        {/* Banners */}
        {sp.auth_success && (
          <div className="banner banner-success">
            ✓ Connected — EthinOS can now access enabled services.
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
            <div className="sidebar-scroll">
              {/* 1) SMART INBOX */}
              <div className="sidebar-card accent-inbox">
                {isMicrosoftConnected ? (
                  <SmartInboxSidebarSection />
                ) : (
                  <>
                    <div className="section-label">
                      <span>Smart Inbox</span>
                    </div>
                    <p className="mini-muted">Connect Outlook/Teams to see deadlines, priority replies, and follow-ups.</p>
                  </>
                )}
              </div>

              {/* 2) TASKS IN HAND */}
              <div className="sidebar-card accent-tasks">
                {isMicrosoftConnected ? (
                  <TasksSidebarSection />
                ) : (
                  <>
                    <div className="section-label">
                      <span>Tasks in hand</span>
                    </div>
                    <p className="mini-muted">Connect Microsoft to manage tasks and nudges.</p>
                  </>
                )}
              </div>

              {/* 3) SCHEDULE A MEET */}
              <div className="sidebar-card accent-meet">
                <div className="section-label">
                  <span>Schedule a meet</span>
                  <QuickPromptButton
                    className="mini-btn"
                    prompt={"What's on my calendar today? Give me a short agenda with times and meeting names."}
                  >
                    Today
                  </QuickPromptButton>
                </div>
                <MeetingsSidebarSection />
              </div>

              {/* 4) INDUSTRY INSIGHT */}
              <div className="sidebar-card accent-insight">
                <NewsSidebarSection />
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
